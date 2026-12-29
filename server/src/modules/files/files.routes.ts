import { Router } from "express";
import { authenticate } from "../../shared/middleware/auth.middleware.js";

import { createFilesController } from "./files.controller.js";
import type FilesService  from "./files.service.js";
import { createFileSchema, updateFileSchema } from "./files.schema.js";

export function createFilesRoutes(filesService: FilesService) {
  const router = Router({ mergeParams: true });
  const controller = createFilesController(filesService);

  router.use(authenticate);

  router.get("/", controller.list);

  router.post(
    "/",
    (req, res, next) => {
      const result = createFileSchema.safeParse(req.body);

      if (!result.success) {
        return res.status(400).json({
          success: false,
          message: "Invalid file data",
          errors: result.error.issues,
        });
      }

      req.body = result.data;
      next();
    },
    controller.create,
  );

  router.get("/:fileId", controller.read);

  router.patch(
    "/:fileId",
    (req, res, next) => {
      const result = updateFileSchema.safeParse(req.body);

      if (!result.success) {
        return res.status(400).json({
          success: false,
          message: "Invalid update data",
          errors: result.error.issues,
        });
      }

      req.body = result.data;
      next();
    },
    controller.update,
  );

  router.delete("/:fileId", controller.delete);

  return router;
}
