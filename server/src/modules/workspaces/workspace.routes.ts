import { Router } from "express";
import WorkspaceController from "./workspace.controller.js";
import WorkspaceService from "./workspace.service.js";

export function createWorkspaceRoutes(workspaceService: WorkspaceService) {
  const router = Router();
  const controller = new WorkspaceController(workspaceService);

  // Workspace collection
  router.get("/", controller.getUserWorkspaces);
  router.post("/", controller.createWorkspace);

  // Workspace actions
  router.get("/:workspaceId/status", controller.getWorkspaceStatus);
  router.post("/:workspaceId/start", controller.startWorkspace);
  router.post("/:workspaceId/stop", controller.stopWorkspace);

  // Workspace resource
  router.get("/:workspaceId", controller.getWorkspace);
  router.delete("/:workspaceId", controller.deleteWorkspace);

  return router;
}
