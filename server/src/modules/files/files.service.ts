import { randomUUID } from "node:crypto";
import path from "node:path";

import type { PrismaClient } from "../../generated/prisma/client.js";
import type { AgentGateway, AgentFileResult } from "../workspaces/gateways/agent.gateway.js";

import type {
  CreateFileInput,
  UpdateFileInput,
} from "./files.schema.js";

const MAX_FILE_SIZE = 2 * 1024 * 1024;

type WorkspaceInfo = {
  id: string;
  status: string;
};

type FileRecord = {
  id: string;
  name: string;
  path: string;
  content: string | null;
  language: string | null;
  isDirectory: boolean;
  projectId: string;
  parentId: string | null;
  createdAt: Date;
  updatedAt: Date;
};

class FilesService {
  constructor(
    private readonly prisma: PrismaClient,
    private readonly agentGateway: AgentGateway,
  ) {}

  // ---------------------------------------------------------------------------
  // Helpers
  // ---------------------------------------------------------------------------

  private async getOwnedProject(projectId: string, userId: string) {
    const project = await this.prisma.project.findFirst({
      where: {
        id: projectId,
        ownerId: userId,
      },
      select: {
        id: true,
      },
    });

    if (!project) {
      throw new Error("PROJECT_NOT_FOUND");
    }

    return project;
  }

  /**
   * Returns the workspace only when it is running.
   *
   * File operations remain available while the workspace is stopped.
   * When it is running, the Agent is updated as part of the operation.
   */
  private async getRunningWorkspace(
    projectId: string,
    userId: string,
  ): Promise<WorkspaceInfo | null> {
    const workspace = await this.prisma.workspace.findFirst({
      where: {
        projectId,
        userId,
        status: "RUNNING",
      },
      select: {
        id: true,
        status: true,
      },
    });

    return workspace;
  }

  private async agentRequest(
    workspaceId: string,
    type: string,
    payload: Record<string, unknown>,
  ): Promise<AgentFileResult> {
    const result = await this.agentGateway.requestAgent<
      Record<string, unknown>,
      AgentFileResult
    >(workspaceId, type, payload);

    if (!result.success) {
      throw new Error(result.error || "AGENT_FILE_OPERATION_FAILED");
    }

    return result;
  }

  private getParentPath(filePath: string): string {
    const parent = path.posix.dirname(filePath);

    return parent === "." ? "" : parent;
  }

  private getFileName(filePath: string): string {
    return path.posix.basename(filePath);
  }

  private async getFile(
    projectId: string,
    fileId: string,
  ): Promise<FileRecord> {
    const file = await this.prisma.projectFile.findFirst({
      where: {
        id: fileId,
        projectId,
      },
    });

    if (!file) {
      throw new Error("FILE_NOT_FOUND");
    }

    return file;
  }

  /**
   * Ensures that the parent directory exists and belongs to this project.
   * Root-level files do not need a parent record.
   */
  private async validateParent(
    projectId: string,
    filePath: string,
    parentId?: string | null,
  ) {
    const parentPath = this.getParentPath(filePath);

    if (!parentPath) {
      if (parentId) {
        throw new Error("INVALID_PARENT");
      }

      return null;
    }

    const parent = await this.prisma.projectFile.findFirst({
      where: {
        projectId,
        path: parentPath,
        isDirectory: true,
      },
      select: {
        id: true,
      },
    });

    if (!parent) {
      throw new Error("INVALID_PARENT");
    }

    if (parentId !== undefined && parent.id !== parentId) {
      throw new Error("INVALID_PARENT");
    }

    return parent.id;
  }

  private validateContentSize(content: string) {
    if (Buffer.byteLength(content, "utf8") > MAX_FILE_SIZE) {
      throw new Error("FILE_TOO_LARGE");
    }
  }

  private async ensurePathAvailable(
    projectId: string,
    filePath: string,
    excludedIds: string[] = [],
  ) {
    const existing = await this.prisma.projectFile.findFirst({
      where: {
        projectId,
        path: filePath,
        ...(excludedIds.length > 0
          ? {
              id: {
                notIn: excludedIds,
              },
            }
          : {}),
      },
      select: {
        id: true,
      },
    });

    if (existing) {
      throw new Error("PATH_ALREADY_EXISTS");
    }
  }

  // ---------------------------------------------------------------------------
  // List
  // ---------------------------------------------------------------------------

  async list(projectId: string, userId: string) {
    await this.getOwnedProject(projectId, userId);

    return this.prisma.projectFile.findMany({
      where: {
        projectId,
      },
      orderBy: {
        path: "asc",
      },
      select: {
        id: true,
        name: true,
        path: true,
        language: true,
        isDirectory: true,
        parentId: true,
        createdAt: true,
        updatedAt: true,
        content: true,
      },
    });
  }

  // ---------------------------------------------------------------------------
  // Create
  // ---------------------------------------------------------------------------

  async create(
    projectId: string,
    userId: string,
    input: CreateFileInput,
  ) {
    await this.getOwnedProject(projectId, userId);

    const parentId = await this.validateParent(
      projectId,
      input.path,
      input.parentId,
    );

    if (this.getFileName(input.path) !== input.name) {
      throw new Error("NAME_PATH_MISMATCH");
    }

    if (input.isDirectory && input.content !== undefined) {
      throw new Error("CANNOT_WRITE_DIRECTORY");
    }

    const content = input.isDirectory
      ? null
      : (input.content ?? "");

    if (content !== null) {
      this.validateContentSize(content);
    }

    await this.ensurePathAvailable(projectId, input.path);

    const workspace = await this.getRunningWorkspace(projectId, userId);

    // Update the live workspace first, if one is running.
    if (workspace) {
      if (input.isDirectory) {
        await this.agentRequest(workspace.id, "file.mkdir", {
          path: input.path,
        });
      } else {
        await this.agentRequest(workspace.id, "file.create", {
          path: input.path,
          content,
        });
      }
    }

    try {
      return await this.prisma.projectFile.create({
        data: {
          name: input.name,
          path: input.path,
          content,
          language: input.isDirectory ? null : (input.language ?? null),
          isDirectory: input.isDirectory,
          projectId,
          parentId,
        },
        select: {
          id: true,
          name: true,
          path: true,
          content: true,
          language: true,
          isDirectory: true,
          parentId: true,
          createdAt: true,
          updatedAt: true,
        },
      });
    } catch (error) {
      // Roll back the Agent operation if the database write fails.
      if (workspace) {
        try {
          await this.agentRequest(workspace.id, "file.delete", {
            path: input.path,
          });
        } catch {
          // The database remains the source of truth.
        }
      }

      throw error;
    }
  }

  // ---------------------------------------------------------------------------
  // Read
  // ---------------------------------------------------------------------------

  async read(projectId: string, userId: string, fileId: string) {
    await this.getOwnedProject(projectId, userId);

    const file = await this.getFile(projectId, fileId);

    if (file.isDirectory) {
      throw new Error("CANNOT_READ_DIRECTORY");
    }

    // PostgreSQL is canonical. Do not read potentially stale container data.
    return {
      id: file.id,
      name: file.name,
      path: file.path,
      language: file.language,
      content: file.content ?? "",
      updatedAt: file.updatedAt,
    };
  }

  // ---------------------------------------------------------------------------
  // Update
  // ---------------------------------------------------------------------------

  async update(
    projectId: string,
    userId: string,
    fileId: string,
    input: UpdateFileInput,
  ) {
    await this.getOwnedProject(projectId, userId);

    const file = await this.getFile(projectId, fileId);

    if (file.isDirectory && input.content !== undefined) {
      throw new Error("CANNOT_WRITE_DIRECTORY");
    }

    if (!file.isDirectory && input.language === null) {
      throw new Error("INVALID_LANGUAGE");
    }

    if (input.content !== undefined) {
      this.validateContentSize(input.content);
    }

    const targetPath =
      input.path ??
      (input.name
        ? path.posix.join(
            this.getParentPath(file.path) || ".",
            input.name,
          )
        : file.path);

    const targetName = this.getFileName(targetPath);

    if (input.name && input.name !== targetName) {
      throw new Error("NAME_PATH_MISMATCH");
    }

    const pathChanged = targetPath !== file.path;

    if (pathChanged) {
      if (file.isDirectory && targetPath.startsWith(`${file.path}/`)) {
        throw new Error("INVALID_DIRECTORY_MOVE");
      }

      await this.validateParent(projectId, targetPath);
      await this.ensurePathAvailable(projectId, targetPath);
    }

    const workspace = await this.getRunningWorkspace(projectId, userId);

    // Handle rename/move separately from content updates.
    if (pathChanged) {
      return this.rename(
        projectId,
        file,
        targetPath,
        workspace,
        input,
      );
    }

    // Sync content to the Agent before committing the DB update.
    if (!file.isDirectory && input.content !== undefined && workspace) {
      await this.agentRequest(workspace.id, "file.write", {
        path: file.path,
        content: input.content,
      });
    }

    return this.prisma.projectFile.update({
      where: {
        id: file.id,
      },
      data: {
        ...(input.content !== undefined
          ? { content: input.content }
          : {}),
        ...(input.language !== undefined
          ? { language: input.language }
          : {}),
      },
      select: {
        id: true,
        name: true,
        path: true,
        content: true,
        language: true,
        isDirectory: true,
        parentId: true,
        createdAt: true,
        updatedAt: true,
      },
    });
  }

  // ---------------------------------------------------------------------------
  // Rename / Move
  // ---------------------------------------------------------------------------

  private async rename(
    projectId: string,
    file: FileRecord,
    targetPath: string,
    workspace: WorkspaceInfo | null,
    input: UpdateFileInput,
  ) {
    const descendants = file.isDirectory
      ? await this.prisma.projectFile.findMany({
          where: {
            projectId,
            path: {
              startsWith: `${file.path}/`,
            },
          },
          orderBy: {
            path: "asc",
          },
        })
      : [];

    const affectedFiles = [file, ...descendants];
    const affectedIds = affectedFiles.map((entry) => entry.id);

    const pathMappings = affectedFiles.map((entry) => {
      const suffix = entry.path.slice(file.path.length);

      return {
        id: entry.id,
        oldPath: entry.path,
        newPath: `${targetPath}${suffix}`,
      };
    });

    // Ensure none of the destination paths collide with unrelated files.
    for (const mapping of pathMappings) {
      await this.ensurePathAvailable(
        projectId,
        mapping.newPath,
        affectedIds,
      );
    }

    const parentId = await this.validateParent(
      projectId,
      targetPath,
    );

    const targetName = this.getFileName(targetPath);

    if (input.name && input.name !== targetName) {
      throw new Error("NAME_PATH_MISMATCH");
    }

    // Move the directory/file in the live workspace first.
    if (workspace) {
      await this.agentRequest(workspace.id, "file.move", {
        path: file.path,
        destination: targetPath,
      });
    }

    try {
      return await this.prisma.$transaction(async (tx) => {
        // Temporary paths avoid unique(projectId, path) collisions
        // when moving a directory or swapping path prefixes.
        for (const mapping of pathMappings) {
          await tx.projectFile.update({
            where: {
              id: mapping.id,
            },
            data: {
              path: `.__runforge_tmp_${randomUUID()}`,
            },
          });
        }

        for (const mapping of pathMappings) {
          const isRoot = mapping.id === file.id;

          await tx.projectFile.update({
            where: {
              id: mapping.id,
            },
            data: {
              path: mapping.newPath,
              name: this.getFileName(mapping.newPath),
              ...(isRoot ? { parentId } : {}),
              ...(isRoot && input.language !== undefined
                ? { language: input.language }
                : {}),
              ...(isRoot && input.content !== undefined
                ? { content: input.content }
                : {}),
            },
          });
        }

        return tx.projectFile.findUniqueOrThrow({
          where: {
            id: file.id,
          },
          select: {
            id: true,
            name: true,
            path: true,
            content: true,
            language: true,
            isDirectory: true,
            parentId: true,
            createdAt: true,
            updatedAt: true,
          },
        });
      });
    } catch (error) {
      // Restore the live workspace if the database transaction fails.
      if (workspace) {
        try {
          await this.agentRequest(workspace.id, "file.move", {
            path: targetPath,
            destination: file.path,
          });
        } catch {
          // A future workspace startup sync will restore DB state.
        }
      }

      throw error;
    }
  }

  // ---------------------------------------------------------------------------
  // Delete
  // ---------------------------------------------------------------------------

  async delete(projectId: string, userId: string, fileId: string) {
    await this.getOwnedProject(projectId, userId);

    const file = await this.getFile(projectId, fileId);

    const workspace = await this.getRunningWorkspace(projectId, userId);

    // Delete from the live workspace first, if running.
    if (workspace) {
      await this.agentRequest(workspace.id, "file.delete", {
        path: file.path,
      });
    }

    try {
      await this.prisma.projectFile.delete({
        where: {
          id: file.id,
        },
      });
    } catch (error) {
      // If metadata deletion fails, the next startup sync can restore it.
      throw new Error("FILE_METADATA_DELETE_FAILED", {
        cause: error,
      });
    }

    return {
      id: file.id,
    };
  }
}

export default FilesService;
