import "dotenv/config";

import { createServer } from "node:http";

import { createApp } from "./app.js";
import { prisma } from "./lib/prisma.js";
import { env } from "./config/env.js";

import { storage } from "./infrastructure/storage/storage.service.js";
import { checkDockerConnection } from "./config/docker.js";
import { dockerService } from "./infrastructure/docker/docker.service.js";
import { TerminalGateway } from "./modules/workspaces/gateways/terminal.gateway.js";
import { AgentGateway } from "./modules/workspaces/gateways/agent.gateway.js";
import ExecutionService from "./modules/execution/execution.service.js";

import WorkspaceManager from "./modules/workspaces/workspace.manager.js";
import WorkspaceService from "./modules/workspaces/workspace.service.js";
import FilesService from "./modules/files/files.service.js";

await storage.init();

async function bootstrap() {
  try {
    await prisma.$connect();
    console.log("PostgreSQL connected");

    await checkDockerConnection();
    console.log("Docker daemon connected");

    if (!env.AGENT_SHARED_SECRET) {
      throw new Error("AGENT_SHARED_SECRET is missing");
    }

    // Shared HTTP server for Express and Agent WebSocket.
    const server = createServer();

    const agentGateway = new AgentGateway({
      server,
      prisma,
      token: env.AGENT_SHARED_SECRET,
    });

    const workspaceManager = new WorkspaceManager(
      prisma,
      dockerService,
      agentGateway,
    );

    const workspaceService = new WorkspaceService(prisma, workspaceManager);
    const filesService = new FilesService(prisma, agentGateway);
    const executionService = new ExecutionService(prisma, agentGateway);

    const app = createApp(workspaceService, filesService, executionService);
    server.on("request", app);

    const terminalGateway = new TerminalGateway(
      server,
      prisma,
      agentGateway,
      env.FRONTEND_URL,
    );

    server.listen(env.PORT, () => {
      console.log(`RunForge API running at http://localhost:${env.PORT}`);
      console.log(`Agent WebSocket: ws://localhost:${env.PORT}/ws/agent`);
      console.log(`Socket.IO: http://localhost:${env.PORT}`);
    });

    let shuttingDown = false;

    const shutdown = async () => {
      if (shuttingDown) return;

      shuttingDown = true;
      console.log("Shutting down RunForge...");

      executionService.close();
      agentGateway.close();

      terminalGateway.close(async () => {
        try {
          await prisma.$disconnect();
          console.log("PostgreSQL disconnected");
          process.exit(0);
        } catch (error) {
          console.error("Shutdown error:", error);
          process.exit(1);
        }
      });

      setTimeout(() => {
        console.error("Forced shutdown");
        process.exit(1);
      }, 10_000).unref();
    };

    process.on("SIGINT", shutdown);
    process.on("SIGTERM", shutdown);
  } catch (error) {
    console.error("Failed to start RunForge:", error);

    await prisma.$disconnect();
    process.exit(1);
  }
}

bootstrap();
