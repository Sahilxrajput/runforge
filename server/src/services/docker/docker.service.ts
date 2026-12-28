import Docker from "dockerode";
import { docker } from "../../config/docker.js";
import { env } from "../../config/env.js";

export type RuntimeType = "node" | "python" | "java" | "cpp" | "react";

interface CreateWorkspaceContainerOptions {
  workspaceId: string;
  projectId: string;
  userId: string;
  runtime: RuntimeType;
}

interface ContainerResult {
  containerId: string;
  containerName: string;
}

const WORKSPACE_PATH = "/workspace";
const CONTAINER_USER = "10001:10001";

const RUNTIME_IMAGES: Record<RuntimeType, string> = {
  node: process.env.NODE_RUNTIME_IMAGE ?? "runforge-node:latest",
  python: process.env.PYTHON_RUNTIME_IMAGE ?? "runforge-python:latest",
  java: process.env.JAVA_RUNTIME_IMAGE ?? "runforge-java:latest",
  cpp: process.env.CPP_RUNTIME_IMAGE ?? "runforge-cpp:latest",
  react: process.env.REACT_RUNTIME_IMAGE ?? "runforge-react:latest",
};

const CONTAINER_LIMITS = {
  memory: 512 * 1024 * 1024,
  memorySwap: 512 * 1024 * 1024,
  nanoCpus: 1_000_000_000,
  pidsLimit: 128,
  shmSize: 64 * 1024 * 1024,
};

const LABEL_PREFIX = "com.runforge";

function getWorkspaceName(workspaceId: string): string {
  const safeId = workspaceId.replace(/[^a-zA-Z0-9_.-]/g, "-");
  return `runforge-workspace-${safeId}`;
}

function getVolumeName(workspaceId: string): string {
  const safeId = workspaceId.replace(/[^a-zA-Z0-9_.-]/g, "-");
  return `runforge-volume-${safeId}`;
}

function isDockerNotFound(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "statusCode" in error &&
    error.statusCode === 404
  );
}

class DockerService {
  /**
   * Ensure a persistent Docker volume exists.
   */
  private async ensureWorkspaceVolume(workspaceId: string): Promise<string> {
    const volumeName = getVolumeName(workspaceId);

    try {
      await docker.getVolume(volumeName).inspect();
    } catch (error) {
      if (!isDockerNotFound(error)) {
        throw error;
      }

      try {
        await docker.createVolume({
          Name: volumeName,
          Labels: {
            [`${LABEL_PREFIX}.managed`]: "true",
            [`${LABEL_PREFIX}.workspace-id`]: workspaceId,
          },
        });
      } catch (createError) {
        // Another request may have created the volume concurrently.
        try {
          await docker.getVolume(volumeName).inspect();
        } catch {
          throw createError;
        }
      }
    }

    return volumeName;
  }

  /**
   * Verify that the runtime image exists locally.
   */
  private async ensureRuntimeImage(image: string): Promise<void> {
    try {
      await docker.getImage(image).inspect();
    } catch (error) {
      if (isDockerNotFound(error)) {
        throw new Error(
          `Runtime image "${image}" was not found. Build it before creating a workspace.`,
        );
      }

      throw error;
    }
  }

  /**
   * Create a persistent Safe Box container.
   *
   * The runtime image must:
   * - Contain the Go Agent.
   * - Run as UID/GID 10001.
   * - Have /workspace owned by that user.
   * - Start the Go Agent as its default process.
   */
  async createWorkspaceContainer(
    options: CreateWorkspaceContainerOptions,
  ): Promise<ContainerResult> {
    const { workspaceId, projectId, userId, runtime } = options;
    
    console.log(`Creating workspace container for workspaceId: ${workspaceId}, projectId: ${projectId}, userId: ${userId}, runtime: ${runtime}`);

    const image = RUNTIME_IMAGES[runtime];

    console.log(`Using runtime image: ${image}`);

    if (!image) {
      throw new Error(`Unsupported runtime: ${runtime}`);
    }
    
    console.log(`Creating container with name: ${getWorkspaceName(workspaceId)}`);
    const containerName = getWorkspaceName(workspaceId);

    // Reuse an existing container.
    const existing = await this.getWorkspaceContainer(workspaceId);

    console.log(`Existing container found: ${existing ? existing.Id : 'none'}`);

    if (existing) {
      return {
        containerId: existing.Id,
        containerName,
      };
    }

    await this.ensureRuntimeImage(image);

    console.log(`Ensuring workspace volume for workspaceId: ${workspaceId}`);
    const volumeName = await this.ensureWorkspaceVolume(workspaceId);

    let container: Docker.Container;

    try {
      container = await docker.createContainer({
        name: containerName,
        Image: image,

        User: CONTAINER_USER,
        WorkingDir: WORKSPACE_PATH,

        Labels: {
          [`${LABEL_PREFIX}.managed`]: "true",
          [`${LABEL_PREFIX}.workspace-id`]: workspaceId,
          [`${LABEL_PREFIX}.project-id`]: projectId,
          [`${LABEL_PREFIX}.user-id`]: userId,
          [`${LABEL_PREFIX}.runtime`]: runtime,
        },

        Env: [
          `WORKSPACE_ID=${workspaceId}`,
          `PROJECT_ID=${projectId}`,
          `RUNTIME=${runtime}`,
          `AGENT_PORT=${env.AGENT_PORT}`,
          `BACKEND_WS_URL=${env.AGENT_BACKEND_WS_URL}`,
          `AGENT_TOKEN=${env.AGENT_SHARED_SECRET}`,
        ],

        HostConfig: {
          Mounts: [
            {
              Type: "volume",
              Source: volumeName,
              Target: WORKSPACE_PATH,
            },
          ],

          // Resource limits.
          Memory: CONTAINER_LIMITS.memory,
          MemorySwap: CONTAINER_LIMITS.memorySwap,
          NanoCpus: CONTAINER_LIMITS.nanoCpus,
          PidsLimit: CONTAINER_LIMITS.pidsLimit,
          ShmSize: CONTAINER_LIMITS.shmSize,

          // Security restrictions.
          ReadonlyRootfs: true,
          CapDrop: ["ALL"],
          SecurityOpt: ["no-new-privileges:true"],

          // Temporary writable storage.
          Tmpfs: {
            "/tmp":
              "rw,nosuid,nodev,noexec,size=64m,uid=10001,gid=10001,mode=1777",
          },

          // Process management.
          Init: true,

          // Development networking.
          // Replace with a controlled network before production.
          NetworkMode: "bridge",

          // Container restart behavior.
          RestartPolicy: {
            Name: "no",
          },

          IpcMode: "private",
          Devices: [],

          // Prevent unlimited container logs.
          LogConfig: {
            Type: "json-file",
            Config: {
              "max-size": "10m",
              "max-file": "3",
            },
          },
        },
      });
    } catch (error) {
      // Handle concurrent container creation.
      const existingContainer = await this.getWorkspaceContainer(workspaceId);

      if (existingContainer) {
        return {
          containerId: existingContainer.Id,
          containerName,
        };
      }

      throw error;
    }

    return {
      containerId: container.id,
      containerName,
    };
  }

  /**
   * Find a workspace container using its stable name.
   */
  async getWorkspaceContainer(
    workspaceId: string,
  ): Promise<Docker.ContainerInspectInfo | null> {
    const containerName = getWorkspaceName(workspaceId);

    try {
      const containers = await docker.listContainers({
        all: true,
        filters: {
          name: [containerName],
        },
      });

      const match = containers.find((container) =>
        container.Names.includes(`/${containerName}`),
      );

      if (!match) {
        return null;
      }

      return await docker.getContainer(match.Id).inspect();
    } catch (error) {
      throw new Error(
        `Failed to find workspace container: ${
          error instanceof Error ? error.message : String(error)
        }`,
      );
    }
  }

  /**
   * Start a stopped workspace container.
   */
  async startContainer(containerId: string): Promise<void> {
    const container = docker.getContainer(containerId);

    const info = await container.inspect();

    if (info.State.Running) {
      return;
    }

    if (info.State.Dead || info.State.Status === "removing") {
      throw new Error(
        `Cannot start container in state "${info.State.Status}".`,
      );
    }

    await container.start();
  }

  /**
   * Stop a running workspace container.
   */
  async stopContainer(containerId: string, timeoutSeconds = 10): Promise<void> {
    const container = docker.getContainer(containerId);

    const info = await container.inspect();

    if (!info.State.Running) {
      return;
    }

    await container.stop({
      t: timeoutSeconds,
    });
  }

  /**
   * Restart a workspace container.
   */
  async restartContainer(
    containerId: string,
    timeoutSeconds = 10,
  ): Promise<void> {
    const container = docker.getContainer(containerId);

    await container.restart({
      t: timeoutSeconds,
    });
  }

  /**
   * Remove a container but preserve its volume.
   */
  async removeContainer(containerId: string): Promise<void> {
    const container = docker.getContainer(containerId);

    try {
      await container.remove({
        force: true,
        v: false,
      });
    } catch (error) {
      if (!isDockerNotFound(error)) {
        throw error;
      }
    }
  }

  /**
   * Permanently remove a workspace volume.
   */
  async removeWorkspaceVolume(workspaceId: string): Promise<void> {
    const volumeName = getVolumeName(workspaceId);

    try {
      await docker.getVolume(volumeName).remove({
        force: false,
      });
    } catch (error) {
      if (!isDockerNotFound(error)) {
        throw error;
      }
    }
  }

  /**
   * Inspect a container.
   */
  async inspectContainer(
    containerId: string,
  ): Promise<Docker.ContainerInspectInfo> {
    return docker.getContainer(containerId).inspect();
  }

  /**
   * Get container logs.
   */
  async getContainerLogs(containerId: string, tail = 100): Promise<Buffer> {
    const logs = await docker.getContainer(containerId).logs({
      stdout: true,
      stderr: true,
      tail,
      timestamps: true,
    });

    return Buffer.isBuffer(logs)
      ? logs
      : Buffer.from(logs as unknown as string);
  }

  /**
   * Check Docker daemon connectivity.
   */
  async ping(): Promise<boolean> {
    try {
      await docker.ping();
      return true;
    } catch {
      return false;
    }
  }

  async replaceWorkspaceContainer(options: {
    workspaceId: string;
    projectId: string;
    userId: string;
    runtime: RuntimeType;
  }) {
    const existing = await this.getWorkspaceContainer(options.workspaceId);

    if (existing) {
      if (existing.State.Running) {
        await this.stopContainer(existing.Id);
      }

      await this.removeContainer(existing.Id);
    }

    return this.createWorkspaceContainer(options);
  }
}

export const dockerService = new DockerService();
