import { prisma } from "../../lib/prisma.js";
import type {
  CreateProjectInput,
  UpdateProjectInput,
} from "./project.schema.js";
import type { TemplateFile } from "./project.templates.js";

interface CreateProjectRepositoryInput {
  data: CreateProjectInput;
  ownerId: string;
  slug: string;
  templateFiles: TemplateFile[];
}

export const projectRepository = {
  async create({
    data,
    ownerId,
    slug,
    templateFiles,
  }: CreateProjectRepositoryInput) {
    return prisma.$transaction(async (tx) => {
      const project = await tx.project.create({
        data: {
          name: data.name,
          template: data.template,
          visibility: data.visibility,
          ...(data.description !== undefined
            ? { description: data.description }
            : {}),
          slug,
          ownerId,
        },
      });

      const directoryMap = new Map<string, string>();

      for (const file of templateFiles) {
        const segments = file.path.split("/");
        const name = segments[segments.length - 1] ?? file.path;

        const parentPath = segments.slice(0, -1).join("/");
        const parentId = parentPath ? directoryMap.get(parentPath) : undefined;

        if (parentPath && !parentId) {
          throw new Error(`Template directory missing: ${parentPath}`);
        }

        const createdFile = await tx.projectFile.create({
          data: {
            name,
            path: file.path,
            content: file.isDirectory ? null : file.content,
            language: file.isDirectory ? null : file.language,
            isDirectory: file.isDirectory ?? false,
            projectId: project.id,
            parentId: parentId ?? null,
          },
        });

        if (file.isDirectory) {
          directoryMap.set(file.path, createdFile.id);
        }
      }

      return project;
    });
  },

  async findAllByOwner(ownerId: string) {
    return prisma.project.findMany({
      where: { ownerId },
      orderBy: { updatedAt: "desc" },
    });
  },

  async findByIdAndOwner(projectId: string, ownerId: string) {
    return prisma.project.findFirst({
      where: {
        id: projectId,
        ownerId,
      },
      include: {
        files: {
          orderBy: { path: "asc" },
        },
      },
    });
  },

  async update(projectId: string, ownerId: string, data: UpdateProjectInput) {
    const result = await prisma.project.updateMany({
      where: {
        id: projectId,
        ownerId,
      },
      data: {
        ...(data.name !== undefined ? { name: data.name } : {}),
        ...(data.description !== undefined
          ? { description: data.description }
          : {}),
        ...(data.visibility !== undefined
          ? { visibility: data.visibility }
          : {}),
      },
    });

    if (result.count === 0) {
      return null;
    }

    return prisma.project.findUnique({
      where: { id: projectId },
    });
  },

  async delete(projectId: string, ownerId: string) {
    const result = await prisma.project.deleteMany({
      where: {
        id: projectId,
        ownerId,
      },
    });

    return result.count > 0;
  },
};
