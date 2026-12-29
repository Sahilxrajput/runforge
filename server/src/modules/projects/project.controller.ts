import type { Request, Response, NextFunction } from "express";

import { projectService } from "./project.service.js";
import { createProjectSchema, updateProjectSchema } from "./project.schema.js";

export class ProjectController {
  async create(req: Request, res: Response, next: NextFunction) {
    try {
      const data = createProjectSchema.parse(req.body);
      const ownerId = res.locals.user.id as string;

      const project = await projectService.create(data, ownerId);

      res.status(201).json({
        success: true,
        message: "Project created successfully",
        data: project,
      });
    } catch (error) {
      next(error);
    }
  }

  async findAll(_req: Request, res: Response, next: NextFunction) {
    try {
      const ownerId = res.locals.user.id as string;

      const projects = await projectService.findAll(ownerId);

      res.json({
        success: true,
        data: projects,
      });
    } catch (error) {
      next(error);
    }
  }

  async findById(
    req: Request<{ projectId: string }>,
    res: Response,
    next: NextFunction,
  ) {
    try {
      const ownerId = res.locals.user.id as string;

      const project = await projectService.findById(
        req.params.projectId,
        ownerId,
      );

      if (!project) {
        return res.status(404).json({
          success: false,
          message: "Project not found",
        });
      }

      res.json({
        success: true,
        data: project,
      });
    } catch (error) {
      next(error);
    }
  }

  async update(
    req: Request<{ projectId: string }>,
    res: Response,
    next: NextFunction,
  ) {
    try {
      const data = updateProjectSchema.parse(req.body);
      const ownerId = res.locals.user.id as string;

      const project = await projectService.update(
        req.params.projectId,
        ownerId,
        data,
      );

      if (!project) {
        return res.status(404).json({
          success: false,
          message: "Project not found",
        });
      }

      res.json({
        success: true,
        data: project,
      });
    } catch (error) {
      next(error);
    }
  }

  async delete(
    req: Request<{ projectId: string }>,
    res: Response,
    next: NextFunction,
  ) {
    try {
      const ownerId = res.locals.user.id as string;

      const deleted = await projectService.delete(
        req.params.projectId,
        ownerId,
      );

      if (!deleted) {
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
  }
}

export const projectController = new ProjectController();
