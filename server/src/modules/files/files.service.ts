import { prisma } from "../../lib/prisma.js";
import { workspaceSync } from "../../services/workspace-sync.service.js";
import type { CreateFileInput, UpdateFileInput } from "./files.schema.js";

export class FilesService {
  private async getOwnedProject(projectId: string, userId: string) {
    const project = await prisma.project.findFirst({
      where: { id: projectId, ownerId: userId },
      select: { id: true },
    });

    if (!project) {
      throw new Error("PROJECT_NOT_FOUND");
    }

    return project;
  }

  private async getFile(projectId: string, fileId: string) {
    const file = await prisma.projectFile.findFirst({
      where: { id: fileId, projectId },
      include: { children: true },
    });

    if (!file) {
      throw new Error("FILE_NOT_FOUND");
    }

    return file;
  }

  private getParentPath(path: string) {
    const index = path.lastIndexOf("/");
    return index === -1 ? null : path.slice(0, index);
  }

  private getFileName(path: string) {
    return path.split("/").pop()!;
  }

  private async validateParent(
    projectId: string,
    path: string,
    parentId?: string,
  ) {
    const parentPath = this.getParentPath(path);

    if (parentPath === null) {
      if (parentId) {
        throw new Error("INVALID_PARENT");
      }

      return null;
    }

    const parent = await prisma.projectFile.findFirst({
      where: {
        ...(parentId ? { id: parentId } : {}),
        projectId,
        path: parentPath,
        isDirectory: true,
      },
      select: {
        id: true,
        path: true,
        isDirectory: true,
      },
    });

    if (!parent) {
      throw new Error("INVALID_PARENT");
    }

    return parent;
  }

   async list(projectId: string, userId: string) {
    await this.getOwnedProject(projectId, userId);

    return prisma.projectFile.findMany({
      where: { projectId },
      orderBy: [{ isDirectory: "desc" }, { path: "asc" }],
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

  async create(projectId: string, userId: string, input: CreateFileInput) {
    await this.getOwnedProject(projectId, userId);

    if (input.name !== this.getFileName(input.path)) {
      throw new Error("NAME_PATH_MISMATCH");
    }

    const parent = await this.validateParent(
      projectId,
      input.path,
      input.parentId,
    );

    const file = await prisma.projectFile.create({
      data: {
        name: input.name,
        path: input.path,
        content: input.isDirectory ? null : (input.content ?? ""),
        language: input.language,
        isDirectory: input.isDirectory,
        parentId: parent?.id ?? null,
        projectId,
      },
    });

    console.log("Created file:", file);

    await workspaceSync.write(projectId, file);

    return file;
  }

  async read(projectId: string, fileId: string, userId: string) {
    await this.getOwnedProject(projectId, userId);

    const file = await this.getFile(projectId, fileId);

    if (file.isDirectory) {
      throw new Error("CANNOT_READ_DIRECTORY");
    }

    return file;
  }

  async update(
    projectId: string,
    fileId: string,
    userId: string,
    input: UpdateFileInput,
  ) {
    await this.getOwnedProject(projectId, userId);

    const existing = await this.getFile(projectId, fileId);

    if (existing.isDirectory && input.content !== undefined) {
      throw new Error("CANNOT_WRITE_DIRECTORY");
    }

    if (input.path && input.path !== existing.path) {
      if (input.name && input.name !== this.getFileName(input.path)) {
        throw new Error("NAME_PATH_MISMATCH");
      }

      // A directory cannot be moved into one of its descendants.
      if (existing.isDirectory && input.path.startsWith(`${existing.path}/`)) {
        throw new Error("INVALID_DIRECTORY_MOVE");
      }

      const parent = await this.validateParent(projectId, input.path);

      return this.rename(projectId, existing, input.path, parent?.id ?? null);
    }

    if (input.name && input.name !== existing.name) {
      const parentPath = this.getParentPath(existing.path);
      const newPath = parentPath ? `${parentPath}/${input.name}` : input.name;

      return this.rename(projectId, existing, newPath, existing.parentId);
    }

    const file = await prisma.projectFile.update({
      where: { id: existing.id, projectId },
      data: {
        ...(input.content !== undefined ? { content: input.content } : {}),
        ...(input.language !== undefined ? { language: input.language } : {}),
      },
    });

    await workspaceSync.write(projectId, file);

    return file;
  }

  private async rename(
    projectId: string,
    existing: {
      id: string;
      path: string;
      name: string;
      isDirectory: boolean;
    },
    newPath: string,
    newParentId: string | null,
  ) {
    const newName = this.getFileName(newPath);

    const descendants = existing.isDirectory
      ? await prisma.projectFile.findMany({
          where: { projectId, path: { startsWith: `${existing.path}/` } },
          select: { id: true, path: true },
        })
      : [];

    const entries = [
      { id: existing.id, path: newPath },
      ...descendants.map((child) => ({
        id: child.id,
        path: newPath + child.path.slice(existing.path.length),
      })),
    ];

    const affectedIds = entries.map((entry) => entry.id);
    const destinationPaths = entries.map((entry) => entry.path);

    if (new Set(destinationPaths).size !== destinationPaths.length) {
      throw new Error("PATH_CONFLICT");
    }

    const conflicts = await prisma.projectFile.findMany({
      where: {
        projectId,
        path: { in: destinationPaths },
        id: { notIn: affectedIds },
      },
      select: { id: true },
    });

    if (conflicts.length > 0) {
      throw new Error("PATH_ALREADY_EXISTS");
    }

    const renamed = await prisma.$transaction(async (tx) => {
      // Temporary unique paths avoid collisions while moving descendants.
      const temporaryPrefix = `__rename_${existing.id}_`;

      for (const [i, entry] of entries.entries()) {
        await tx.projectFile.update({
          where: { id: entry.id },
          data: { path: `${temporaryPrefix}${i}` },
        });
      }

      for (const [i, entry] of entries.entries()) {
        await tx.projectFile.update({
          where: { id: entry.id },
          data: {
            path: entry.path,
            ...(i === 0
              ? { name: newName, parentId: newParentId }
              : { name: this.getFileName(entry.path) }),
          },
        });
      }

      return tx.projectFile.findUniqueOrThrow({
        where: { id: existing.id },
      });
    });

    await workspaceSync.move(projectId, existing.path, renamed.path);

    return renamed;
  }

  async delete(projectId: string, fileId: string, userId: string) {
    await this.getOwnedProject(projectId, userId);

    const file = await this.getFile(projectId, fileId);

    await prisma.projectFile.delete({
      where: { id: file.id },
    });

    await workspaceSync.remove(projectId, file.path);

    return { id: file.id };
  }
}

export const filesService = new FilesService();
