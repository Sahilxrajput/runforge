import type { Server as HttpServer } from "node:http";
import { Server as SocketIOServer, type Socket } from "socket.io";
import { fromNodeHeaders } from "better-auth/node";
import { auth } from "../../lib/auth.js";
import type { PrismaClient } from "../../generated/prisma/client.js";
import type { AgentGateway } from "../../websocket/agent.gateway.js";

interface TerminalPayload {
  workspaceId: string;
  terminalId: string;
  cols?: number;
  rows?: number;
  data?: string;
}

export class TerminalGateway {
  private readonly io: SocketIOServer;

  constructor(
    server: HttpServer,
    private readonly prisma: PrismaClient,
    private readonly agentGateway: AgentGateway,
    frontendUrl: string,
  ) {
    this.io = new SocketIOServer(server, {
      cors: {
        origin: frontendUrl,
        credentials: true,
      },
      maxHttpBufferSize: 64 * 1024,
    });

    this.io.use(async (socket, next) => {
      try {
        const session = await auth.api.getSession({
          headers: fromNodeHeaders(socket.handshake.headers),
        });

        if (!session?.user?.id) {
          return next(new Error("Unauthorized"));
        }

        socket.data.userId = session.user.id;
        next();
      } catch {
        next(new Error("Authentication failed"));
      }
    });

    this.io.on("connection", (socket) => {
      this.handleConnection(socket);
    });

    // Forward asynchronous Agent events to connected browser clients.
    this.agentGateway.onTerminalEvent((workspaceId, type, payload) => {
      this.io.to(`workspace:${workspaceId}`).emit(type, {
        workspaceId,
        ...payload,
      });
    });

    this.agentGateway.onExecutionEvent((workspaceId, type, payload) => {
      this.io.to(`workspace:${workspaceId}`).emit(type, {
        workspaceId,
        ...payload,
      });
    });
  }

  private async verifyWorkspace(
    workspaceId: string,
    userId: string,
  ): Promise<boolean> {
    const workspace = await this.prisma.workspace.findFirst({
      where: {
        id: workspaceId,
        userId,
        status: "RUNNING",
      },
      select: { id: true },
    });

    return !!workspace;
  }

  private handleConnection(socket: Socket): void {
    const userId = socket.data.userId as string;

    socket.on("terminal:start", async (payload: TerminalPayload) => {
      try {
        console.log("[Socket] terminal:start", {
          socketId: socket.id,
          userId,
          workspaceId: payload?.workspaceId,
        });

        if (!payload?.workspaceId) {
          throw new Error("Workspace ID is required");
        }

        if (!(await this.verifyWorkspace(payload.workspaceId, userId))) {
          throw new Error("Workspace not found or not running");
        }

        const terminalId = payload.terminalId;

        if (!terminalId || terminalId.length > 128) {
          throw new Error("Invalid terminal ID");
        }

        const result = await this.agentGateway.requestAgent<
          { terminalId: string; cols: number; rows: number },
          { success?: boolean; error?: string }
        >(payload.workspaceId, "terminal.start", {
          terminalId,
          cols: Math.min(Math.max(payload.cols ?? 80, 20), 300),
          rows: Math.min(Math.max(payload.rows ?? 24, 5), 100),
        });

        if (result?.success === false || result?.error) {
          throw new Error(result.error ?? "Failed to start terminal");
        }

        const room = `workspace:${payload.workspaceId}`;
        await socket.join(room);

        socket.emit("terminal:started", {
          workspaceId: payload.workspaceId,
          terminalId,
        });
      } catch (error) {
        socket.emit("terminal:error", {
          workspaceId: payload?.workspaceId,
          terminalId: payload?.terminalId,
          message: error instanceof Error ? error.message : "Terminal error",
        });
      }
    });

    socket.on("terminal:input", async (payload: TerminalPayload) => {
      try {
        if (
          !payload?.workspaceId ||
          !payload.terminalId ||
          typeof payload.data !== "string"
        ) {
          throw new Error("Invalid terminal input");
        }

        if (!(await this.verifyWorkspace(payload.workspaceId, userId))) {
          throw new Error("Workspace not found or not running");
        }

        const sent = this.agentGateway.sendToAgent(
          payload.workspaceId,
          "terminal.input",
          {
            terminalId: payload.terminalId,
            data: payload.data,
          },
        );

        if (!sent) throw new Error("Workspace Agent is disconnected");
      } catch (error) {
        socket.emit("terminal:error", {
          terminalId: payload?.terminalId,
          message: error instanceof Error ? error.message : "Input failed",
        });
      }
    });

    socket.on("terminal:resize", async (payload: TerminalPayload) => {
      try {
        if (
          !payload?.workspaceId ||
          !payload.terminalId ||
          !Number.isInteger(payload.cols) ||
          !Number.isInteger(payload.rows)
        ) {
          throw new Error("Invalid terminal dimensions");
        }

        if (!(await this.verifyWorkspace(payload.workspaceId, userId))) {
          throw new Error("Workspace not found or not running");
        }

        const sent = this.agentGateway.sendToAgent(
          payload.workspaceId,
          "terminal.resize",
          {
            terminalId: payload.terminalId,
            cols: Math.min(Math.max(payload.cols!, 20), 300),
            rows: Math.min(Math.max(payload.rows!, 5), 100),
          },
        );

        if (!sent) {
          throw new Error("Workspace Agent is disconnected");
        }
      } catch (error) {
        socket.emit("terminal:error", {
          terminalId: payload?.terminalId,
          message: error instanceof Error ? error.message : "Resize failed",
        });
      }
    });

    socket.on("terminal:stop", async (payload: TerminalPayload) => {
      try {
        if (!payload?.workspaceId || !payload.terminalId) {
          throw new Error("Invalid terminal stop request");
        }

        if (!(await this.verifyWorkspace(payload.workspaceId, userId))) {
          throw new Error("Workspace not found or not running");
        }

        const sent = this.agentGateway.sendToAgent(
          payload.workspaceId,
          "terminal.stop",
          {
            terminalId: payload.terminalId,
          },
        );

        if (!sent) {
          throw new Error("Workspace Agent is disconnected");
        }
      } catch (error) {
        socket.emit("terminal:error", {
          terminalId: payload?.terminalId,
          message: error instanceof Error ? error.message : "Stop failed",
        });
      }
    });

    socket.on(
      "terminal:join",
      async (
        payload: { workspaceId: string },
        callback?: (response: { success: boolean; message?: string }) => void,
      ) => {
        try {
          console.log("[Socket] terminal:join", {
            socketId: socket.id,
            userId,
            workspaceId: payload?.workspaceId,
          });

          if (!payload?.workspaceId) {
            throw new Error("Workspace ID is required.");
          }

          const valid = await this.verifyWorkspace(payload.workspaceId, userId);

          if (!valid) {
            throw new Error("Workspace not found or not running.");
          }

          await socket.join(`workspace:${payload.workspaceId}`);

          callback?.({
            success: true,
          });
        } catch (error) {
          callback?.({
            success: false,
            message:
              error instanceof Error
                ? error.message
                : "Failed to join workspace.",
          });
        }
      },
    );

    socket.on("terminal:leave", async (payload: { workspaceId: string }) => {
      if (payload?.workspaceId) {
        await socket.leave(`workspace:${payload.workspaceId}`);
      }
    });
  }

  close(callback?: () => void): void {
    this.io.close(callback);
  }
}
