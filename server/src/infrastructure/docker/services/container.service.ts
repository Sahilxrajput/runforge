import Docker from "dockerode";
import { docker } from "../docker.client.js";
import {
  CONTAINER_LIMITS,
  CONTAINER_USER,
  LABEL_PREFIX,
  RUNTIME_IMAGES,
  WORKSPACE_PATH,
} from "../docker.constants.js";
import { getWorkspaceName, isDockerNotFound } from "../docker.helpers.js";
import type {
  ContainerResult,
  CreateWorkspaceContainerOptions,
  WorkspaceContainerInfo,
} from "../docker.types.js";
import { env } from "../../../config/env.js";
import { DockerImageService } from "./image.service.js";
import { DockerVolumeService } from "./volume.service.js";

export class DockerContainerService {
  constructor(
    private readonly volumes: DockerVolumeService,
    private readonly images: DockerImageService,
  ) {}

  async createWorkspaceContainer(
    options: CreateWorkspaceContainerOptions,
  ): Promise<ContainerResult> {
    const { workspaceId, projectId, userId, runtime } = options;
    const image = RUNTIME_IMAGES[runtime];

    if (!image) throw new Error(`Unsupported runtime: ${runtime}`);

    const containerName = getWorkspaceName(workspaceId);
    const existing = await this.getWorkspaceContainer(workspaceId);

    if (existing) {
      return { containerId: existing.Id, containerName };
    }

    await this.images.ensureRuntimeImage(image);
    const volumeName = await this.volumes.ensureWorkspaceVolume(workspaceId);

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
            { Type: "volume", Source: volumeName, Target: WORKSPACE_PATH },
          ],
          Memory: CONTAINER_LIMITS.memory,
          MemorySwap: CONTAINER_LIMITS.memorySwap,
          NanoCpus: CONTAINER_LIMITS.nanoCpus,
          PidsLimit: CONTAINER_LIMITS.pidsLimit,
          ShmSize: CONTAINER_LIMITS.shmSize,
          ReadonlyRootfs: true,
          CapDrop: ["ALL"],
          SecurityOpt: ["no-new-privileges:true"],
          Tmpfs: {
            "/tmp":
              "rw,nosuid,nodev,noexec,size=64m,uid=10001,gid=10001,mode=1777",
          },
          Init: true,
          // Development networking. Replace with controlled networking before production.
          NetworkMode: "bridge",
          RestartPolicy: { Name: "no" },
          IpcMode: "private",
          Devices: [],
          LogConfig: {
            Type: "json-file",
            Config: { "max-size": "10m", "max-file": "3" },
          },
        },
      });
    } catch (error) {
      // Handle concurrent container creation without masking the original error.
      const existingContainer = await this.getWorkspaceContainer(workspaceId);
      if (existingContainer) {
        return { containerId: existingContainer.Id, containerName };
      }
      throw error;
    }

    return { containerId: container.id, containerName };
  }

  async getWorkspaceContainer(
    workspaceId: string,
  ): Promise<WorkspaceContainerInfo | null> {
    const containerName = getWorkspaceName(workspaceId);

    try {
      const containers = await docker.listContainers({
        all: true,
        filters: { name: [containerName] },
      });
      const match = containers.find((container) =>
        container.Names.includes(`/${containerName}`),
      );

      if (!match) return null;
      return await docker.getContainer(match.Id).inspect();
    } catch (error) {
      throw new Error(
        `Failed to find workspace container: ${error instanceof Error ? error.message : String(error)}`,
      );
    }
  }

  async startContainer(containerId: string): Promise<void> {
    const container = docker.getContainer(containerId);
    const info = await container.inspect();

    if (info.State.Running) return;
    if (info.State.Dead || info.State.Status === "removing") {
      throw new Error(`Cannot start container in state "${info.State.Status}".`);
    }

    await container.start();
  }

  async stopContainer(containerId: string, timeoutSeconds = 10): Promise<void> {
    const container = docker.getContainer(containerId);
    const info = await container.inspect();

    if (!info.State.Running) return;
    await container.stop({ t: timeoutSeconds });
  }

  async restartContainer(containerId: string, timeoutSeconds = 10): Promise<void> {
    await docker.getContainer(containerId).restart({ t: timeoutSeconds });
  }

  async removeContainer(containerId: string): Promise<void> {
    try {
      await docker.getContainer(containerId).remove({ force: true, v: false });
    } catch (error) {
      if (!isDockerNotFound(error)) throw error;
    }
  }

  async inspectContainer(containerId: string): Promise<WorkspaceContainerInfo> {
    return docker.getContainer(containerId).inspect();
  }

  async getContainerLogs(containerId: string, tail = 100): Promise<Buffer> {
    const logs = await docker.getContainer(containerId).logs({
      stdout: true,
      stderr: true,
      tail,
      timestamps: true,
    });

    return Buffer.isBuffer(logs) ? logs : Buffer.from(logs as unknown as string);
  }

  async ping(): Promise<boolean> {
    try {
      await docker.ping();
      return true;
    } catch {
      return false;
    }
  }
}
