import { Router } from "express";
import { z } from "zod";
import { prisma } from "../../lib/prisma.js";
import { authenticate } from "../../shared/middleware/auth.middleware.js";
import { PROJECT_TEMPLATES } from "./project.templates.js";

const router = Router();

router.use(authenticate);

const createProjectSchema = z.object({
  name: z.string().trim().min(1).max(80),
  description: z.string().max(2000).optional(),
  template: z
    .enum(["node", "react", "python", "java", "javascript", "cpp"])
    .default("node"),
  visibility: z.enum(["PRIVATE", "PUBLIC"]).default("PRIVATE"),
});

const updateProjectSchema = z.object({
  name: z.string().trim().min(1).max(80).optional(),
  description: z.string().max(2000).nullable().optional(),
  visibility: z.enum(["PRIVATE", "PUBLIC"]).optional(),
});

function createSlug(name: string) {
  return name
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

// CREATE PROJECT
router.post("/", async (req, res, next) => {
  try {
    const data = createProjectSchema.parse(req.body);
    const ownerId = res.locals.user.id as string;

    const template = PROJECT_TEMPLATES[data.template];

    if (!template) {
      throw new Error(`Unsupported project template: ${data.template}`);
    }

    const templateFiles = template.files;

    const baseSlug = createSlug(data.name);
    const slug = `${baseSlug}-${crypto.randomUUID().slice(0, 8)}`;

    const project = await prisma.$transaction(async (tx) => {
      const newProject = await tx.project.create({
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
            projectId: newProject.id,
            parentId: parentId ?? null,
          },
        });

        if (file.isDirectory) {
          directoryMap.set(file.path, createdFile.id);
        }
      }

      return newProject;
    });

    res.status(201).json({
      success: true,
      message: "Project created successfully",
      data: project,
    });
  } catch (error) {
    console.error("Project creation error:", error);
    next(error);
  }
});

// LIST PROJECTS
router.get("/", async (_req, res, next) => {
  try {
    const projects = await prisma.project.findMany({
      where: {
        ownerId: res.locals.user.id,
      },
      orderBy: {
        updatedAt: "desc",
      },
    });

    res.json({
      success: true,
      data: projects,
    });
  } catch (error) {
    next(error);
  }
});

// GET SINGLE PROJECT
router.get("/:projectId", async (req, res, next) => {
  try {
    const project = await prisma.project.findFirst({
      where: {
        id: req.params.projectId,
        ownerId: res.locals.user.id,
      },
      include: {
        files: {
          orderBy: { path: "asc" },
        },
      },
    });

    if (!project) {
      return res.status(404).json({
        success: false,
        message: "Project not found",
      });
    }

    res.json({ success: true, data: project });
  } catch (error) {
    next(error);
  }
});

// UPDATE PROJECT
router.patch("/:projectId", async (req, res, next) => {
  try {
    const data = updateProjectSchema.parse(req.body);

    const result = await prisma.project.updateMany({
      where: {
        id: req.params.projectId,
        ownerId: res.locals.user.id,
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
      return res.status(404).json({
        success: false,
        message: "Project not found",
      });
    }

    const project = await prisma.project.findUnique({
      where: { id: req.params.projectId },
    });

    res.json({ success: true, data: project });
  } catch (error) {
    next(error);
  }
});

// DELETE PROJECT
router.delete("/:projectId", async (req, res, next) => {
  try {
    const result = await prisma.project.deleteMany({
      where: {
        id: req.params.projectId,
        ownerId: res.locals.user.id,
      },
    });

    if (result.count === 0) {
      return res.status(404).json({
        success: false,
        message: "Project not found",
      });
    }

    res.json({
      success: true,
      message: "Project deleted",
    });
  } catch (error) {
    next(error);
  }
});

export default router;
