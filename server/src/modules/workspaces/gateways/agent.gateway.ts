import { randomUUID, timingSafeEqual } from "node:crypto";
import type { Server } from "node:http";
import { WebSocket, WebSocketServer, type RawData } from "ws";
import type { PrismaClient } from "../../../generated/prisma/client.js";

const AGENT_WS_PATH = "/ws/agent";
const PROTOCOL_VERSION = "1.0";
const REGISTRATION_TIMEOUT_MS = 10_000;

interface AgentMessage<T = unknown> {
  type: string;
  id?: string;
  version: string;
  timestamp: number;
  payload: T;
}

export type TerminalAgentEvent = (
  workspaceId: string,
  type: "terminal:output" | "terminal:exit" | "terminal:error",
  payload: Record<string, unknown>,
) => void;

interface RegisterPayload {
  workspaceId: string;
  projectId: string;
  runtime: string;
  containerId: string;
}

interface HeartbeatPayload {
  workspaceId: string;
  status?: string;
}

interface AgentConnection {
  socket: WebSocket;
  workspaceId: string;
  containerId: string;
  registeredAt: Date;
  lastHeartbeatAt: Date;
  ready: boolean;
}

interface PendingAgentRequest {
  workspaceId: string;
  socket: WebSocket;
  resolve: (payload: unknown) => void;
  reject: (error: Error) => void;
  timeout: ReturnType<typeof setTimeout>;
}

export interface AgentFileResult {
  success: boolean;
  path?: string;
  content?: string;
  entries?: Array<{
    name: string;
    isDir: boolean;
    size: number;
  }>;
  error?: string;
}

export type ExecutionAgentEvent = (
  workspaceId: string,
  type: "execution:output" | "execution:completed" | "execution:error",
  payload: Record<string, unknown>,
) => void;

interface AgentGatewayOptions {
  prisma: PrismaClient;
  server: Server;
  token: string;
}

function safeCompare(a: string, b: string): boolean {
  const first = Buffer.from(a);
  const second = Buffer.from(b);

  if (first.length !== second.length) {
    return false;
  }

  return timingSafeEqual(first, second);
}

function parseMessage<T>(raw: RawData): AgentMessage<T> {
  const text = raw.toString();
  const message = JSON.parse(text) as AgentMessage<T>;

  if (
    !message ||
    typeof message.type !== "string" ||
    message.version !== PROTOCOL_VERSION ||
    typeof message.timestamp !== "number"
  ) {
    throw new Error("Invalid Agent message envelope");
  }

  return message;
}

function sendMessage<T>(
  socket: WebSocket,
  type: string,
  payload: T,
  id?: string,
): void {
  if (socket.readyState !== WebSocket.OPEN) {
    return;
  }

  const message: AgentMessage<T> = {
    type,
    ...(id ? { id } : {}),
    version: PROTOCOL_VERSION,
    timestamp: Date.now(),
    payload,
  };

  socket.send(JSON.stringify(message));
}

export class AgentGateway {
  private readonly wss: WebSocketServer;
  private readonly terminalListeners = new Set<TerminalAgentEvent>();
  private readonly executionListeners = new Set<ExecutionAgentEvent>();
  private readonly agents = new Map<string, AgentConnection>();
  private readonly pendingRequests = new Map<string, PendingAgentRequest>();
  private readonly readinessWaiters = new Map<
    string,
    {
      resolve: () => void;
      reject: (error: Error) => void;
      timeout: ReturnType<typeof setTimeout>;
    }
  >();

  constructor(private readonly options: AgentGatewayOptions) {
    this.wss = new WebSocketServer({
      noServer: true,
      maxPayload: 4 * 1024 * 1024,
    });

    this.options.server.on("upgrade", (request, socket, head) => {
      const url = new URL(request.url ?? "/", "http://localhost");

      if (url.pathname !== AGENT_WS_PATH) {
        return;
      }

      const authorization = request.headers.authorization;
      const expected = `Bearer ${this.options.token}`;

      if (!authorization || !safeCompare(authorization, expected)) {
        socket.write("HTTP/1.1 401 Unauthorized\r\n\r\n");
        socket.destroy();
        return;
      }

      this.wss.handleUpgrade(request, socket, head, (ws) => {
        this.wss.emit("connection", ws, request);
      });
    });

    this.wss.on("connection", (socket) => {
      this.handleConnection(socket);
    });
  }

  waitForAgentReady(workspaceId: string, timeoutMs = 30_000): Promise<void> {
    const connection = this.agents.get(workspaceId);

    // Agent is already registered and ready.
    if (connection?.ready && connection.socket.readyState === WebSocket.OPEN) {
      return Promise.resolve();
    }

    return new Promise((resolve, reject) => {
      const previous = this.readinessWaiters.get(workspaceId);

      if (previous) {
        clearTimeout(previous.timeout);
        previous.reject(new Error("Agent readiness wait was replaced"));
      }

      const timeout = setTimeout(() => {
        const current = this.readinessWaiters.get(workspaceId);

        // Don't delete a newer waiter.
        if (current?.timeout === timeout) {
          this.readinessWaiters.delete(workspaceId);
          reject(
            new Error(`Agent readiness timeout for workspace ${workspaceId}`),
          );
        }
      }, timeoutMs);

      this.readinessWaiters.set(workspaceId, {
        resolve,
        reject,
        timeout,
      });
    });
  }

  private handleAgentResponse(
    workspaceId: string,
    socket: WebSocket,
    message: AgentMessage,
  ): void {
    console.log("[Agent Gateway] Received agent response:", {
      workspaceId,
      type: message.type,
      id: message.id,
    });

    if (!message.id) {
      console.warn("[Agent Gateway] Response missing request ID");
      return;
    }

    const pending = this.pendingRequests.get(message.id);

    if (!pending) {
      console.warn(`[Agent Gateway] No pending request found: ${message.id}`);
      return;
    }

    // Ensure the response belongs to the correct workspace and connection.
    if (pending.workspaceId !== workspaceId || pending.socket !== socket) {
      console.warn("[Agent Gateway] Agent response identity mismatch");
      return;
    }

    clearTimeout(pending.timeout);
    this.pendingRequests.delete(message.id);

    pending.resolve(message.payload);
  }

  async requestAgent<TPayload, TResult = unknown>(
    workspaceId: string,
    type: string,
    payload: TPayload,
    timeoutMs = 15_000,
  ): Promise<TResult> {
    const connection = this.agents.get(workspaceId);

    if (!connection || connection.socket.readyState !== WebSocket.OPEN) {
      throw new Error("Workspace Agent is not connected.");
    }

    if (!connection.ready) {
      throw new Error("Workspace Agent is not ready.");
    }

    const requestId = randomUUID();

    const message: AgentMessage<TPayload> = {
      type,
      id: requestId,
      version: PROTOCOL_VERSION,
      timestamp: Date.now(),
      payload,
    };

    return new Promise<TResult>((resolve, reject) => {
      const timeout = setTimeout(() => {
        const pending = this.pendingRequests.get(requestId);

        if (!pending) return;

        this.pendingRequests.delete(requestId);

        reject(new Error(`Agent request timed out: ${type}`));
      }, timeoutMs);

      this.pendingRequests.set(requestId, {
        workspaceId,
        socket: connection.socket,
        resolve: (result) => resolve(result as TResult),
        reject,
        timeout,
      });

      try {
        console.log("[Agent Gateway] Sending request:", {
          workspaceId,
          type,
          id: requestId,
        });
        connection.socket.send(JSON.stringify(message), (error) => {
          if (!error) return;

          const pending = this.pendingRequests.get(requestId);

          if (!pending) return;

          clearTimeout(pending.timeout);
          this.pendingRequests.delete(requestId);

          pending.reject(
            new Error(`Failed to send Agent request: ${error.message}`),
          );
        });
      } catch (error) {
        const pending = this.pendingRequests.get(requestId);

        if (pending) {
          clearTimeout(pending.timeout);
          this.pendingRequests.delete(requestId);

          pending.reject(
            error instanceof Error
              ? error
              : new Error("Failed to send Agent request"),
          );
        }
      }
    });
  }

  private handleConnection(socket: WebSocket): void {
    let registered = false;
    let registeredWorkspaceId: string | null = null;

    const registrationTimeout = setTimeout(() => {
      if (!registered) {
        socket.close(1008, "Registration timeout");
      }
    }, REGISTRATION_TIMEOUT_MS);

    socket.on("message", async (raw) => {
      try {
        const message = parseMessage(raw);

        if (!registered) {
          if (message.type !== "agent.register") {
            throw new Error("Agent must register first");
          }

          const payload = message.payload as RegisterPayload;

          await this.registerAgent(socket, payload);

          registered = true;
          registeredWorkspaceId = payload.workspaceId;
          clearTimeout(registrationTimeout);

          sendMessage(socket, "agent.registered", {
            workspaceId: payload.workspaceId,
            status: "connected",
          });

          return;
        }

        switch (message.type) {
          case "agent.heartbeat": {
            const payload = message.payload as HeartbeatPayload;

            if (payload.workspaceId !== registeredWorkspaceId) {
              throw new Error("Workspace identity mismatch");
            }

            await this.handleHeartbeat(payload.workspaceId);

            sendMessage(socket, "agent.heartbeat.ack", {
              workspaceId: payload.workspaceId,
              timestamp: Date.now(),
            });

            break;
          }

          case "agent.pong": {
            const connection = this.agents.get(registeredWorkspaceId!);

            if (connection?.socket === socket) {
              connection.lastHeartbeatAt = new Date();
            }

            break;
          }

          case "agent.ready": {
            const connection = this.agents.get(registeredWorkspaceId!);

            if (connection?.socket === socket) {
              connection.ready = true;

              const waiter = this.readinessWaiters.get(registeredWorkspaceId!);

              if (waiter) {
                clearTimeout(waiter.timeout);
                this.readinessWaiters.delete(registeredWorkspaceId!);
                waiter.resolve();
              }

              console.log(
                `[Agent Gateway] Workspace ${registeredWorkspaceId} is ready`,
              );
            }

            break;
          }

          case "file.result": {
            this.handleAgentResponse(registeredWorkspaceId!, socket, message);

            break;
          }

          case "terminal.started": {
            this.handleAgentResponse(registeredWorkspaceId!, socket, message);
            break;
          }

          case "terminal.output": {
            this.emitTerminalEvent(
              registeredWorkspaceId!,
              "terminal:output",
              message.payload,
            );
            break;
          }

          case "terminal.exit": {
            this.emitTerminalEvent(
              registeredWorkspaceId!,
              "terminal:exit",
              message.payload,
            );
            break;
          }

          case "execution.started": {
            this.handleAgentResponse(registeredWorkspaceId!, socket, message);
            break;
          }

          case "execution.output": {
            this.emitExecutionEvent(
              registeredWorkspaceId!,
              "execution:output",
              message.payload,
            );
            break;
          }

          case "execution.completed": {
            this.emitExecutionEvent(
              registeredWorkspaceId!,
              "execution:completed",
              message.payload,
            );
            break;
          }

          case "execution.error": {
            if (message.id) {
              this.handleAgentResponse(registeredWorkspaceId!, socket, message);
            } else {
              this.emitExecutionEvent(
                registeredWorkspaceId!,
                "execution:error",
                message.payload,
              );
            }
            break;
          }

          case "terminal.error": {
            if (message.id) {
              // A correlated error response, such as a failed terminal.start.
              this.handleAgentResponse(registeredWorkspaceId!, socket, message);
            } else {
              // An asynchronous error from an already running terminal.
              this.emitTerminalEvent(
                registeredWorkspaceId!,
                "terminal:error",
                message.payload,
              );
            }
            break;
          }

          case "agent.error": {
            console.error(`[Agent:${registeredWorkspaceId}]`, message.payload);
            break;
          }

          default:
            console.warn(
              `[Agent:${registeredWorkspaceId}] Unknown message:`,
              message.type,
            );
        }
      } catch (error) {
        const reason =
          error instanceof Error ? error.message : "Invalid message";

        console.error("[Agent Gateway]", reason);

        sendMessage(socket, "agent.error", {
          message: reason,
        });

        socket.close(1008, "Invalid Agent message");
      }
    });

    socket.on("close", () => {
      clearTimeout(registrationTimeout);

      if (registeredWorkspaceId) {
        void this.handleDisconnect(registeredWorkspaceId, socket);
      }
    });

    socket.on("error", (error) => {
      console.error("[Agent Gateway] Socket error:", error);
    });
  }

  onExecutionEvent(listener: ExecutionAgentEvent): () => void {
    this.executionListeners.add(listener);

    return () => {
      this.executionListeners.delete(listener);
    };
  }

  private emitExecutionEvent(
    workspaceId: string,
    type: "execution:output" | "execution:completed" | "execution:error",
    payload: unknown,
  ): void {
    const data =
      payload && typeof payload === "object"
        ? (payload as Record<string, unknown>)
        : {};

    for (const listener of this.executionListeners) {
      listener(workspaceId, type, data);
    }
  }

  private rejectPendingRequests(
    workspaceId: string,
    socket: WebSocket,
    error: Error,
  ): void {
    for (const [requestId, pending] of this.pendingRequests) {
      if (pending.workspaceId !== workspaceId || pending.socket !== socket) {
        continue;
      }

      clearTimeout(pending.timeout);
      this.pendingRequests.delete(requestId);
      pending.reject(error);
    }
  }

  private async registerAgent(
    socket: WebSocket,
    payload: RegisterPayload,
  ): Promise<void> {
    if (
      !payload.workspaceId ||
      !payload.projectId ||
      !payload.runtime ||
      !payload.containerId
    ) {
      throw new Error("Incomplete Agent registration");
    }

    // Docker's default hostname is the first 12 characters
    // of its full container ID.
    if (payload.containerId.length < 12) {
      throw new Error("Invalid container identity");
    }

    const workspace = await this.options.prisma.workspace.findUnique({
      where: {
        id: payload.workspaceId,
      },
      select: {
        id: true,
        projectId: true,
        runtime: true,
        containerId: true,
        status: true,
      },
    });

    if (!workspace) {
      throw new Error("Workspace not found");
    }

    if (workspace.projectId !== payload.projectId) {
      throw new Error("Project identity mismatch");
    }

    if (workspace.runtime !== payload.runtime) {
      throw new Error("Runtime mismatch");
    }

    if (!workspace.containerId) {
      throw new Error("Workspace has no registered container");
    }

    const expectedContainerId = workspace.containerId.toLowerCase();
    const actualContainerId = payload.containerId.toLowerCase();

    if (!expectedContainerId.startsWith(actualContainerId)) {
      throw new Error("Container identity mismatch");
    }

    const previous = this.agents.get(payload.workspaceId);

    if (previous && previous.socket !== socket) {
      previous.socket.close(4001, "Replaced by a new Agent");
    }

    const now = new Date();

    this.agents.set(payload.workspaceId, {
      socket,
      workspaceId: payload.workspaceId,
      containerId: workspace.containerId,
      registeredAt: now,
      lastHeartbeatAt: now,
      ready: false,
    });

    console.info(`[Agent Gateway] Registered workspace ${payload.workspaceId}`);
  }

  private async handleHeartbeat(workspaceId: string): Promise<void> {
    const connection = this.agents.get(workspaceId);

    if (!connection) {
      throw new Error("Agent is not registered");
    }

    connection.lastHeartbeatAt = new Date();

    await this.options.prisma.workspace.updateMany({
      where: {
        id: workspaceId,
        containerId: connection.containerId,
      },
      data: {
        lastActiveAt: connection.lastHeartbeatAt,
      },
    });
  }

  private async handleDisconnect(
    workspaceId: string,
    socket: WebSocket,
  ): Promise<void> {
    const connection = this.agents.get(workspaceId);

    // Ignore disconnect events from replaced connections.
    if (!connection || connection.socket !== socket) {
      return;
    }

    this.rejectPendingRequests(
      workspaceId,
      socket,
      new Error("Agent disconnected"),
    );

    const waiter = this.readinessWaiters.get(workspaceId);

    if (waiter) {
      clearTimeout(waiter.timeout);
      this.readinessWaiters.delete(workspaceId);
      waiter.reject(new Error("Agent disconnected before becoming ready"));
    }

    this.agents.delete(workspaceId);

    await this.options.prisma.workspace.updateMany({
      where: {
        id: workspaceId,
        containerId: connection.containerId,
        status: {
          in: ["STARTING", "RUNNING"],
        },
      },
      data: {
        status: "ERROR",
      },
    });

    console.info(`[Agent Gateway] Disconnected workspace ${workspaceId}`);
  }

  onTerminalEvent(listener: TerminalAgentEvent): () => void {
    this.terminalListeners.add(listener);

    return () => {
      this.terminalListeners.delete(listener);
    };
  }

  private emitTerminalEvent(
    workspaceId: string,
    type: "terminal:output" | "terminal:exit" | "terminal:error",
    payload: unknown,
  ): void {
    for (const listener of this.terminalListeners) {
      listener(
        workspaceId,
        type,
        payload && typeof payload === "object"
          ? (payload as Record<string, unknown>)
          : {},
      );
    }
  }

  isConnected(workspaceId: string): boolean {
    const connection = this.agents.get(workspaceId);

    return !!connection && connection.socket.readyState === WebSocket.OPEN;
  }

  sendToAgent<T>(
    workspaceId: string,
    type: string,
    payload: T,
    id?: string,
  ): boolean {
    const connection = this.agents.get(workspaceId);

    if (!connection || connection.socket.readyState !== WebSocket.OPEN) {
      return false;
    }

    sendMessage(connection.socket, type, payload, id);
    return true;
  }

  getConnectedWorkspaceIds(): string[] {
    return [...this.agents.keys()];
  }

  sendExecutionInput(
    workspaceId: string,
    executionId: string,
    data: string,
  ): boolean {
    return this.sendToAgent(workspaceId, "execution.input", {
      executionId,
      data,
    });
  }

  close(): void {
    // Reject readiness waiters.
    for (const [workspaceId, waiter] of this.readinessWaiters) {
      clearTimeout(waiter.timeout);
      waiter.reject(new Error("Agent Gateway is shutting down"));
      this.readinessWaiters.delete(workspaceId);
    }

    // Reject pending Agent requests.
    for (const [requestId, pending] of this.pendingRequests) {
      clearTimeout(pending.timeout);
      pending.reject(new Error("Agent Gateway is shutting down"));
      this.pendingRequests.delete(requestId);
    }

    // Close Agent connections.
    for (const connection of this.agents.values()) {
      connection.socket.close(1001, "Backend shutting down");
    }

    this.agents.clear();
    this.wss.close();
  }
}
