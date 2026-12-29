import { Router } from "express";
import WorkspaceController from "./workspace.controller.js";
import WorkspaceService from "./workspace.service.js";
import ExecutionController from "../execution/execution.controller.js";
import ExecutionService from "../execution/execution.service.js";

export function createWorkspaceRoutes(
  workspaceService: WorkspaceService,
  executionService: ExecutionService,
) {
  const router = Router();

  const controller = new WorkspaceController(workspaceService);
  const executionController = new ExecutionController(executionService);

  router.get("/", controller.getUserWorkspaces);
  router.post("/", controller.createWorkspace);

  // Execution actions
  router.post("/:workspaceId/executions", executionController.startExecution);

  router.get(
    "/:workspaceId/executions/:executionId",
    executionController.getExecution,
  );

  router.post(
    "/:workspaceId/executions/:executionId/input",
    executionController.sendInput,
  );

  router.post(
    "/:workspaceId/executions/:executionId/cancel",
    executionController.cancelExecution,
  );

  // Workspace actions
  router.get("/:workspaceId/status", controller.getWorkspaceStatus);
  router.post("/:workspaceId/start", controller.startWorkspace);
  router.post("/:workspaceId/stop", controller.stopWorkspace);

  // Workspace resource
  router.get("/:workspaceId", controller.getWorkspace);
  router.delete("/:workspaceId", controller.deleteWorkspace);
  router.post("/:workspaceId/rebuild", controller.replaceWorkspace);
  return router;
}
