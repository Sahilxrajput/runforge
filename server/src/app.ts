import express from "express";
import cors from "cors";
import { toNodeHandler } from "better-auth/node";

import { auth } from "./lib/auth.js";
import projectRoutes from "./modules/projects/project.routes.js";

import { createFilesRoutes } from "./modules/files/files.routes.js";
import type FilesService from "./modules/files/files.service.js";

import { createWorkspaceRoutes } from "./modules/workspaces/workspace.routes.js";
import type WorkspaceService from "./modules/workspaces/workspace.service.js";
import type ExecutionService from "./modules/execution/execution.service.js";

import { errorHandler } from "./shared/middleware/error.middleware.js";
import { env } from "./config/env.js";

export function createApp(
  workspaceService: WorkspaceService,
  filesService: FilesService,
  executionService: ExecutionService,
) {
  const app = express();

  app.use(
    cors({
      origin: env.FRONTEND_URL,
      credentials: true,
    }),
  );

  app.all("/api/auth/*splat", toNodeHandler(auth));

  app.use(express.json({ limit: "3mb" }));

  app.get("/health", (_req, res) => {
    res.json({
      success: true,
      service: "RunForge API",
    });
  });

  app.use("/api/projects", projectRoutes);

  app.use("/api/projects/:projectId/files", createFilesRoutes(filesService));

  app.use(
    "/api/workspaces",
    createWorkspaceRoutes(workspaceService, executionService),
  );

  app.use(errorHandler);

  return app;
}
