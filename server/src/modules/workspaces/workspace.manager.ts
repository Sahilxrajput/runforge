import { PrismaClient } from "../../generated/prisma/client.js";
import {
  dockerService,
  type RuntimeType,
} from "../../infrastructure/docker/docker.service.js";
import type {
  AgentGateway,
  AgentFileResult,
} from "./gateways/agent.gateway.js";

const SUPPORTED_RUNTIMES = new Set<RuntimeType>([
  "node",
  "python",
  "java",
  "cpp",
  "react",
]);

const AGENT_REQUEST_TIMEOUT = 60_000;
const MAX_WORKSPACE_FILES = 1000;

type WorkspaceRecord = {
  id: string;
  projectId: string;
  userId: string;
  runtime: string;
  containerId: string | null;
};

type ProjectFileRecord = {
  id: string;
  name: string;
  path: string;
  content: string | null;
  isDirectory: boolean;
};

class WorkspaceManager {
  /**
   * Prevent duplicate lifecycle operations for the same workspace
   * inside this server process.
   */
  private readonly locks = new Map<string, Promise<unknown>>();

  constructor(
    private readonly prisma: PrismaClient,
    private readonly docker: typeof dockerService,
    private readonly agentGateway: AgentGateway,
  ) {}

  // ---------------------------------------------------------------------------
  // Workspace locking
  // ---------------------------------------------------------------------------

  private async withWorkspaceLock<T>(
    workspaceId: string,
    operation: () => Promise<T>,
  ): Promise<T> {
    const previous = this.locks.get(workspaceId);

    const current = Promise.resolve(previous)
      .catch(() => undefined)
      .then(operation);

    this.locks.set(workspaceId, current);

    try {
      return await current;
    } finally {
      if (this.locks.get(workspaceId) === current) {
        this.locks.delete(workspaceId);
      }
    }
  }

  // ---------------------------------------------------------------------------
  // Workspace helpers
  // ---------------------------------------------------------------------------

  private async findWorkspace(
    workspaceId: string,
    userId: string,
  ): Promise<WorkspaceRecord> {
    const workspace = await this.prisma.workspace.findFirst({
      where: {
        id: workspaceId,
        userId,
      },
      select: {
        id: true,
        projectId: true,
        userId: true,
        runtime: true,
        containerId: true,
      },
    });

    if (!workspace) {
      throw new Error("Workspace not found.");
    }

    return workspace;
  }

  private getRuntime(runtime: string): RuntimeType {
    if (!SUPPORTED_RUNTIMES.has(runtime as RuntimeType)) {
      throw new Error(`Unsupported workspace runtime: ${runtime}`);
    }

    return runtime as RuntimeType;
  }

  // ---------------------------------------------------------------------------
  // Agent communication
  // ---------------------------------------------------------------------------

  private async agentRequest(
    workspaceId: string,
    type: string,
    payload: Record<string, unknown>,
  ): Promise<AgentFileResult> {
    const result = await this.agentGateway.requestAgent<
      Record<string, unknown>,
      AgentFileResult
    >(workspaceId, type, payload, AGENT_REQUEST_TIMEOUT);

    if (!result.success) {
      throw new Error(result.error || `Agent operation failed: ${type}`);
    }

    return result;
  }

  // ---------------------------------------------------------------------------
  // Project file synchronization
  // ---------------------------------------------------------------------------

  /**
   * Synchronize PostgreSQL project files into the workspace filesystem.
   *
   * PostgreSQL is the source of truth.
   * Container files must never overwrite database content.
   */
  private async syncProjectFiles(
    workspaceId: string,
    projectId: string,
  ): Promise<void> {
    const files: ProjectFileRecord[] = await this.prisma.projectFile.findMany({
      where: {
        projectId,
      },
      select: {
        id: true,
        name: true,
        path: true,
        content: true,
        isDirectory: true,
      },
      orderBy: {
        path: "asc",
      },
    });

    if (files.length > MAX_WORKSPACE_FILES) {
      throw new Error(
        `Workspace contains more than ${MAX_WORKSPACE_FILES} entries. Sync limit exceeded.`,
      );
    }

    // Directories must exist before files inside them are written.
    const directories = files
      .filter((file) => file.isDirectory)
      .sort((a, b) => a.path.split("/").length - b.path.split("/").length);

    const regularFiles = files.filter((file) => !file.isDirectory);

    // Step 1: Create directories.
    for (const directory of directories) {
      await this.agentRequest(workspaceId, "file.mkdir", {
        path: directory.path,
      });
    }

    // Step 2: Write file contents from PostgreSQL.
    for (const file of regularFiles) {
      await this.agentRequest(workspaceId, "file.write", {
        path: file.path,
        content: file.content ?? "",
      });
    }

    // Step 3: Remove stale files that are not present in PostgreSQL.
    await this.agentRequest(workspaceId, "workspace.sync", {
      entries: files.map((file) => ({
        path: file.path,
        isDirectory: file.isDirectory,
      })),
    });
  }

  // ---------------------------------------------------------------------------
  // Start workspace
  // ---------------------------------------------------------------------------

  /**
   * Start a workspace.
   *
   * Reuses an existing container whenever possible.
   * Creates a container only when one does not exist.
   *
   * The workspace becomes RUNNING only after:
   * 1. Container is started.
   * 2. Agent registers and becomes ready.
   * 3. PostgreSQL files are synchronized successfully.
   */
  async startWorkspace(workspaceId: string, userId: string) {
    return this.withWorkspaceLock(workspaceId, async () => {
      const workspace = await this.findWorkspace(workspaceId, userId);

      const runtime = this.getRuntime(workspace.runtime);

      await this.prisma.workspace.update({
        where: {
          id: workspaceId,
        },
        data: {
          status: "STARTING",
        },
      });

      try {
        let container = await this.docker.getWorkspaceContainer(workspaceId);

        let containerId: string;
        let isRunning = false;

        if (!container) {
          const created = await this.docker.createWorkspaceContainer({
            workspaceId,
            projectId: workspace.projectId,
            userId,
            runtime,
          });

          containerId = created.containerId;
        } else {
          containerId = container.Id;
          isRunning = container.State.Running;
        }

        // Persist container ID before Agent registration.
        await this.prisma.workspace.update({
          where: {
            id: workspaceId,
          },
          data: {
            containerId,
          },
        });

        // Don't restart an already-running container.
        if (!isRunning) {
          await this.docker.startContainer(containerId);
        }

        // Wait until the Agent registers and becomes ready.
        await this.agentGateway.waitForAgentReady(workspaceId, 30_000);

        // Synchronize PostgreSQL -> Docker before marking RUNNING.
        await this.syncProjectFiles(workspaceId, workspace.projectId);

        return await this.prisma.workspace.update({
          where: {
            id: workspaceId,
          },
          data: {
            status: "RUNNING",
            lastActiveAt: new Date(),
          },
        });
      } catch (error) {
        await this.prisma.workspace.update({
          where: {
            id: workspaceId,
          },
          data: {
            status: "ERROR",
          },
        });

        throw error;
      }
    });
  }

  // ---------------------------------------------------------------------------
  // Stop workspace
  // ---------------------------------------------------------------------------

  /**
   * Stop a workspace without deleting its persistent volume.
   */
  async stopWorkspace(workspaceId: string, userId: string) {
    return this.withWorkspaceLock(workspaceId, async () => {
      await this.findWorkspace(workspaceId, userId);

      await this.prisma.workspace.update({
        where: {
          id: workspaceId,
        },
        data: {
          status: "STOPPING",
        },
      });

      try {
        const container = await this.docker.getWorkspaceContainer(workspaceId);

        if (container?.State.Running) {
          await this.docker.stopContainer(container.Id);
        }

        return await this.prisma.workspace.update({
          where: {
            id: workspaceId,
          },
          data: {
            status: "STOPPED",
            containerId: container?.Id ?? null,
            lastActiveAt: new Date(),
          },
        });
      } catch (error) {
        await this.prisma.workspace.update({
          where: {
            id: workspaceId,
          },
          data: {
            status: "ERROR",
          },
        });

        throw error;
      }
    });
  }

  // ---------------------------------------------------------------------------
  // Destroy workspace container
  // ---------------------------------------------------------------------------

  /**
   * Permanently remove a workspace container and its volume.
   *
   * This does not delete the PostgreSQL workspace or project.
   * The caller should delete those records separately.
   */
  async destroyWorkspaceContainer(
    workspaceId: string,
    userId: string,
  ): Promise<void> {
    return this.withWorkspaceLock(workspaceId, async () => {
      const workspace = await this.findWorkspace(workspaceId, userId);

      const container = await this.docker.getWorkspaceContainer(workspace.id);

      if (container) {
        if (container.State.Running) {
          await this.docker.stopContainer(container.Id);
        }

        await this.docker.removeContainer(container.Id);
      }

      await this.docker.removeWorkspaceVolume(workspace.id);

      await this.prisma.workspace.update({
        where: {
          id: workspaceId,
        },
        data: {
          status: "STOPPED",
          containerId: null,
          previewPort: null,
          terminalId: null,
        },
      });
    });
  }

  // ---------------------------------------------------------------------------
  // Container status
  // ---------------------------------------------------------------------------

  /**
   * Get the actual Docker container state.
   * This is useful for reconciliation and debugging.
   */
  async getWorkspaceContainerStatus(workspaceId: string, userId: string) {
    const workspace = await this.findWorkspace(workspaceId, userId);

    const container = await this.docker.getWorkspaceContainer(workspace.id);

    if (!container) {
      return {
        exists: false,
        running: false,
        status: "NOT_CREATED",
      };
    }

    return {
      exists: true,
      running: container.State.Running,
      status: container.State.Status,
      containerId: container.Id,
    };
  }

  async replaceWorkspace(workspaceId: string, userId: string) {
    return this.withWorkspaceLock(workspaceId, async () => {
      console.log(`[WorkspaceManager] Replace init: workspace=${workspaceId}`);

      const workspace = await this.findWorkspace(workspaceId, userId);
      const runtime = this.getRuntime(workspace.runtime);

      const byId = await this.prisma.workspace.findUnique({
        where: {
          id: workspaceId,
        },
        select: {
          id: true,
          userId: true,
          runtime: true,
          projectId: true,
        },
      });

      console.log("[WorkspaceManager] Database lookup:", byId);
      console.log("[WorkspaceManager] Requested user:", userId);

      await this.prisma.workspace.update({
        where: { id: workspaceId },
        data: { status: "STARTING" },
      });

      try {
        console.log(
          `[WorkspaceManager] Replacing container: workspace=${workspaceId}`,
        );

        const container = await this.docker.replaceWorkspaceContainer({
          workspaceId,
          projectId: workspace.projectId,
          userId,
          runtime,
        });

        await this.prisma.workspace.update({
          where: { id: workspaceId },
          data: { containerId: container.containerId },
        });

        await this.docker.startContainer(container.containerId);
        console.log(
          `[WorkspaceManager] Container started: workspace=${workspaceId}, container=${container.containerId}`,
        );

        await this.agentGateway.waitForAgentReady(workspaceId, 30_000);
        console.log(`[WorkspaceManager] Agent ready: workspace=${workspaceId}`);

        await this.syncProjectFiles(workspaceId, workspace.projectId);
        console.log(
          `[WorkspaceManager] Project files synced: workspace=${workspaceId}`,
        );

        const replaced = await this.prisma.workspace.update({
          where: { id: workspaceId },
          data: {
            status: "RUNNING",
            lastActiveAt: new Date(),
          },
        });

        console.log(
          `[WorkspaceManager] Replace complete: workspace=${workspaceId}`,
        );
        return replaced;
      } catch (error) {
        console.error(
          `[WorkspaceManager] Replace failed: workspace=${workspaceId}`,
          error,
        );

        await this.prisma.workspace.update({
          where: { id: workspaceId },
          data: { status: "ERROR" },
        });

        throw error;
      }
    });
  }
}

export default WorkspaceManager;
