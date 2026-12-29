import { Router } from "express";

import { authenticate } from "../../middleware/auth.middleware.js";
import { projectController } from "./project.controller.js";

const router = Router();

router.use(authenticate);

router.post("/", projectController.create);
router.get("/", projectController.findAll);
router.get("/:projectId", projectController.findById);
router.patch("/:projectId", projectController.update);
router.delete("/:projectId", projectController.delete);

export default router;
