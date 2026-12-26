import type { Request, Response, NextFunction } from "express";
import type FilesService  from "./files.service.js";

function handleError(error: unknown, res: Response): boolean {
  const message = error instanceof Error ? error.message : "INTERNAL_ERROR";

  const statusMap: Record<string, number> = {
    PROJECT_NOT_FOUND: 404,
    FILE_NOT_FOUND: 404,
    WORKSPACE_NOT_RUNNING: 409,
    "Workspace Agent is not connected.": 409,
    "Workspace Agent is not ready.": 409,
    INVALID_PARENT: 400,
    NAME_PATH_MISMATCH: 400,
    CANNOT_READ_DIRECTORY: 400,
    CANNOT_WRITE_DIRECTORY: 400,
    INVALID_DIRECTORY_MOVE: 400,
    PATH_CONFLICT: 409,
    PATH_ALREADY_EXISTS: 409,
    FILE_METADATA_DELETE_FAILED: 500,
  };

  const status = statusMap[message];

  if (!status) return false;

  console.error(`Error: ${message}, Status: ${status}`);

  res.status(status).json({
    success: false,
    message,
  });

  return true;
}

export function createFilesController(filesService: FilesService) {
  return {
    async list(req: Request, res: Response, next: NextFunction) {
      try {
        const files = await filesService.list(
          req.params.projectId as string,
          res.locals.user.id,
        );

        res.json({ success: true, data: files });
      } catch (error) {
        if (!handleError(error, res)) next(error);
      }
    },

    async create(req: Request, res: Response, next: NextFunction) {
      try {
        const file = await filesService.create(
          req.params.projectId as string,
          res.locals.user.id,
          req.body,
        );

        res.status(201).json({
          success: true,
          message: "File created successfully",
          data: file,
        });
      } catch (error) {
        if (!handleError(error, res)) next(error);
      }
    },

    async read(req: Request, res: Response, next: NextFunction) {
      try {
        const file = await filesService.read(
          req.params.projectId as string,
          res.locals.user.id,
          req.params.fileId as string,
        );

        res.json({ success: true, data: file });
      } catch (error) {
        if (!handleError(error, res)) next(error);
      }
    },

    async update(req: Request, res: Response, next: NextFunction) {
      try {
        const file = await filesService.update(
          req.params.projectId as string,
          res.locals.user.id,
          req.params.fileId as string,
          req.body,
        );

        res.json({ success: true, data: file });
      } catch (error) {
        if (!handleError(error, res)) next(error);
      }
    },

    async delete(req: Request, res: Response, next: NextFunction) {
      try {
        const result = await filesService.delete(
          req.params.projectId as string,
          res.locals.user.id,
          req.params.fileId as string,
        );

        res.json({
          success: true,
          message: "File deleted",
          data: result,
        });
      } catch (error) {
        if (!handleError(error, res)) next(error);
      }
    },
  };
}
