import { PrismaClient } from "../../generated/prisma/client.js";
import WorkspaceManager from "./workspace.manager.js";
import type { RuntimeType } from "../../infrastructure/docker/docker.service.js";

const TEMPLATE_RUNTIME_MAP: Record<string, RuntimeType> = {
  javascript: "node",
  python: "python",
  java: "java",
  cpp: "cpp",
  react: "react",
};

interface CreateWorkspaceInput {
  projectId: string;
  userId: string;
}

class WorkspaceService {
  constructor(
    private readonly prisma: PrismaClient,
    private readonly workspaceManager: WorkspaceManager,
  ) {}

  /**
   * Create a workspace for an existing project.
   * A workspace is initialized as STOPPED.
   */
  async createWorkspace(input: CreateWorkspaceInput) {
    const { projectId, userId } = input;

    const project = await this.prisma.project.findFirst({
      where: {
        id: projectId,
        ownerId: userId,
      },
      select: {
        id: true,
        template: true,
      },
    });

    if (!project) {
      throw new Error("Project not found.");
    }

    const runtime = TEMPLATE_RUNTIME_MAP[project.template];

    if (!runtime) {
      throw new Error(`Unsupported project template: ${project.template}`);
    }

    // Reuse an existing workspace for this project.
    const existingWorkspace = await this.prisma.workspace.findFirst({
      where: {
        projectId,
        userId,
      },
    });

    if (existingWorkspace) {
      return existingWorkspace;
    }

    return this.prisma.workspace.create({
      data: {
        projectId,
        userId,
        runtime,
        status: "STOPPED",
      },
    });
  }

  /**
   * Start a workspace and its Docker container.
   */
  async startWorkspace(workspaceId: string, userId: string) {
    return this.workspaceManager.startWorkspace(workspaceId, userId);
  }

  /**
   * Stop a workspace without deleting its files.
   */
  async stopWorkspace(workspaceId: string, userId: string) {
    return this.workspaceManager.stopWorkspace(workspaceId, userId);
  }

  /**
   * Get workspace details with project information.
   */
  async getWorkspace(workspaceId: string, userId: string) {
    const workspace = await this.prisma.workspace.findFirst({
      where: {
        id: workspaceId,
        userId,
      },
      include: {
        project: {
          select: {
            id: true,
            name: true,
            slug: true,
            template: true,
          },
        },
      },
    });

    if (!workspace) {
      throw new Error("Workspace not found.");
    }

    return workspace;
  }

  /**
   * List all workspaces belonging to the authenticated user.
   */
  async getUserWorkspaces(userId: string) {
    return this.prisma.workspace.findMany({
      where: {
        userId,
      },
      include: {
        project: {
          select: {
            id: true,
            name: true,
            slug: true,
            template: true,
          },
        },
      },
      orderBy: {
        updatedAt: "desc",
      },
    });
  }

  /**
   * Get actual Docker container status.
   */
  async getWorkspaceStatus(workspaceId: string, userId: string) {
    await this.getWorkspace(workspaceId, userId);

    return this.workspaceManager.getWorkspaceContainerStatus(
      workspaceId,
      userId,
    );
  }

  /**
   * Permanently delete a workspace and its Docker resources.
   *
   * This also deletes execution records through the database
   * cascade relationship.
   */
  async deleteWorkspace(workspaceId: string, userId: string) {
    const workspace = await this.prisma.workspace.findFirst({
      where: {
        id: workspaceId,
        userId,
      },
      select: {
        id: true,
      },
    });

    if (!workspace) {
      throw new Error("Workspace not found.");
    }

    // Remove container and persistent volume first.
    await this.workspaceManager.destroyWorkspaceContainer(workspaceId, userId);

    // Then delete the database record.
    return this.prisma.workspace.delete({
      where: {
        id: workspaceId,
      },
    });
  }

  /**
 * Replace the workspace container with the latest runtime image.
 * Persistent workspace volume and project files are preserved.
 */
async replaceWorkspace(workspaceId: string, userId: string) {
  return this.workspaceManager.replaceWorkspace(workspaceId, userId);
}

}

export default WorkspaceService;
