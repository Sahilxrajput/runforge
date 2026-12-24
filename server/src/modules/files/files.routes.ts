import { Router } from "express";
import { authenticate } from "../../middleware/auth.middleware.js";

import { filesController } from "./files.controller.js";
import { createFileSchema, updateFileSchema } from "./files.schema.js";

const router = Router({ mergeParams: true });

router.use(authenticate);

router.get("/", filesController.list);

router.post(
  "/",
  (req, res, next) => {
    try {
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
    } catch (error) {
      next(error);
    }
  },
  filesController.create,
);

router.get("/:fileId", filesController.read);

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
  filesController.update,
);

router.delete("/:fileId", filesController.delete);

export default router;
