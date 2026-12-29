import { PrismaClient } from "../../generated/prisma/client.js";
import type {
  AgentGateway,
  ExecutionAgentEvent,
} from "../workspaces/gateways/agent.gateway.js";
import { posix } from "node:path";

const MAX_OUTPUT_BYTES = 1024 * 1024;

interface StartExecutionInput {
  workspaceId: string;
  userId: string;
  entryPath: string;
}

interface ExecutionStartResult {
  executionId: string;
}

export class ExecutionService {
  private readonly eventQueues = new Map<string, Promise<void>>();
  private readonly unsubscribe: () => void;

  constructor(
    private readonly prisma: PrismaClient,
    private readonly agentGateway: AgentGateway,
  ) {
    const listener: ExecutionAgentEvent = (workspaceId, type, payload) => {
      this.queueAgentEvent(workspaceId, type, payload);
    };

    this.unsubscribe = this.agentGateway.onExecutionEvent(listener);
  }

  private queueAgentEvent(
    workspaceId: string,
    type: "execution:output" | "execution:completed" | "execution:error",
    payload: Record<string, unknown>,
  ) {
    const executionId = payload.executionId;

    if (typeof executionId !== "string" || !executionId) return;

    const previous = this.eventQueues.get(executionId) ?? Promise.resolve();

    const current = previous
      .then(() =>
        this.handleAgentEvent(workspaceId, executionId, type, payload),
      )
      .catch((error) => {
        console.error("[ExecutionService] Event handling failed:", error);
      })
      .finally(() => {
        if (this.eventQueues.get(executionId) === current) {
          this.eventQueues.delete(executionId);
        }
      });

    this.eventQueues.set(executionId, current);
  }

  private async handleAgentEvent(
    workspaceId: string,
    executionId: string,
    type: "execution:output" | "execution:completed" | "execution:error",
    payload: Record<string, unknown>,
  ) {
    const execution = await this.prisma.execution.findFirst({
      where: {
        id: executionId,
        workspaceId,
      },
      select: {
        id: true,
        status: true,
        stdout: true,
        stderr: true,
      },
    });

    if (!execution || !["QUEUED", "RUNNING"].includes(execution.status)) {
      return;
    }

    if (type === "execution:output") {
      const stream = payload.stream;
      const data = payload.data;

      if (
        (stream !== "stdout" && stream !== "stderr") ||
        typeof data !== "string"
      ) {
        return;
      }

      const current = stream === "stdout" ? execution.stdout : execution.stderr;
      const remaining = Math.max(
        0,
        MAX_OUTPUT_BYTES - Buffer.byteLength(current),
      );
      const chunk = Buffer.from(data).subarray(0, remaining).toString();

      if (!chunk) return;

      await this.prisma.execution.update({
        where: { id: executionId },
        data:
          stream === "stdout"
            ? { stdout: { set: execution.stdout + chunk } }
            : { stderr: { set: execution.stderr + chunk } },
      });

      return;
    }

    if (type === "execution:error") {
      const message =
        typeof payload.error === "string" ? payload.error : "Execution failed";

      await this.prisma.execution.update({
        where: { id: executionId },
        data: {
          status: "FAILED",
          stderr: execution.stderr + message + "\n",
          finishedAt: new Date(),
        },
      });

      return;
    }

    const exitCode =
      typeof payload.exitCode === "number" ? payload.exitCode : 1;

    const durationMs =
      typeof payload.durationMs === "number" ? payload.durationMs : null;

    const status =
      payload.status === "TIMED_OUT"
        ? "TIMED_OUT"
        : payload.status === "CANCELLED"
          ? "CANCELLED"
          : exitCode === 0
            ? "COMPLETED"
            : "FAILED";

    await this.prisma.execution.update({
      where: { id: executionId },
      data: {
        status,
        exitCode,
        durationMs,
        finishedAt: new Date(),
      },
    });
  }

  /**
   * Get a specific execution belonging to an authenticated user's workspace.
   */
  async getExecution(workspaceId: string, executionId: string, userId: string) {
    const execution = await this.prisma.execution.findFirst({
      where: {
        id: executionId,
        workspaceId,
        userId,
        workspace: {
          userId,
        },
      },
    });

    if (!execution) {
      throw new Error("Execution not found.");
    }

    return execution;
  }

  async startExecution(input: StartExecutionInput) {
    const { workspaceId, userId, entryPath } = input;

    const workspace = await this.prisma.workspace.findFirst({
      where: {
        id: workspaceId,
        userId,
        status: "RUNNING",
      },
      select: {
        id: true,
        projectId: true,
        runtime: true,
      },
    });

    if (!workspace) {
      throw new Error("Workspace not found or not running.");
    }

    const normalizedPath = posix.normalize(entryPath);

    if (
      !entryPath ||
      entryPath.length > 240 ||
      entryPath.includes("\\") ||
      posix.isAbsolute(entryPath) ||
      normalizedPath !== entryPath ||
      normalizedPath === "." ||
      normalizedPath === ".." ||
      normalizedPath.startsWith("../")
    ) {
      throw new Error("Invalid entry file path.");
    }

    // Validate the entry file against the workspace runtime.
    const supportedExtensions: Record<string, RegExp> = {
      node: /\.(js|mjs|cjs)$/,
      python: /\.py$/,
      java: /\.java$/,
      cpp: /\.(cpp|cc|cxx|c)$/,
    };

    const extensionValidator = supportedExtensions[workspace.runtime];

    if (!extensionValidator) {
      throw new Error(
        `Execution is not supported for runtime: ${workspace.runtime}`,
      );
    }

    if (!extensionValidator.test(normalizedPath)) {
      throw new Error(`Invalid ${workspace.runtime} entry file path.`);
    }

    const file = await this.prisma.projectFile.findFirst({
      where: {
        projectId: workspace.projectId,
        path: normalizedPath,
        isDirectory: false,
      },
      select: { id: true },
    });

    if (!file) {
      throw new Error("Entry file not found in the project.");
    }

    const command =
      workspace.runtime === "python"
        ? `python3 ${normalizedPath}`
        : `node ${normalizedPath}`;

    const execution = await this.prisma.execution.create({
      data: {
        workspaceId,
        userId,
        command,
        cwd: "/workspace",
        status: "QUEUED",
      },
    });

    try {
      await this.prisma.execution.update({
        where: { id: execution.id },
        data: {
          status: "RUNNING",
          startedAt: new Date(),
        },
      });

      const result = await this.agentGateway.requestAgent<
        {
          executionId: string;
          runtime: string;
          entryPath: string;
        },
        ExecutionStartResult & { error?: string }
      >(workspaceId, "execution.start", {
        executionId: execution.id,
        runtime: workspace.runtime,
        entryPath: normalizedPath,
      });

      console.log(`[ExecutionService] Agent response for execution.start:`, result);

      if (result?.error) {
        throw new Error(result.error);
      }

      return {
        ...execution,
        status: "RUNNING" as const,
      };
    } catch (error) {
      await this.prisma.execution.update({
        where: { id: execution.id },
        data: {
          status: "FAILED",
          stderr: error instanceof Error ? error.message : "Execution failed",
          finishedAt: new Date(),
        },
      });

      throw error;
    }
  }

  async sendInput(
    workspaceId: string,
    executionId: string,
    userId: string,
    data: string,
  ) {
    if (typeof data !== "string" || data.length === 0) {
      throw new Error("Invalid execution input.");
    }

    if (Buffer.byteLength(data, "utf8") > 64 * 1024) {
      throw new Error("Execution input is too large.");
    }

    const execution = await this.prisma.execution.findFirst({
      where: {
        id: executionId,
        workspaceId,
        userId,
        status: "RUNNING",
        workspace: {
          userId,
        },
      },
      select: {
        id: true,
      },
    });

    if (!execution) {
      throw new Error("Running execution not found.");
    }

    const sent = this.agentGateway.sendToAgent(workspaceId, "execution.input", {
      executionId,
      data,
    });

    if (!sent) {
      throw new Error("Workspace Agent is disconnected.");
    }

    return { success: true };
  }

  async cancelExecution(
    workspaceId: string,
    executionId: string,
    userId: string,
  ) {
    const execution = await this.prisma.execution.findFirst({
      where: {
        id: executionId,
        workspaceId,
        userId,
        status: "RUNNING",
      },
      select: { id: true },
    });

    if (!execution) {
      throw new Error("Running execution not found.");
    }

    const sent = this.agentGateway.sendToAgent(
      workspaceId,
      "execution.cancel",
      { executionId },
    );

    if (!sent) {
      throw new Error("Workspace Agent is disconnected.");
    }

    return this.prisma.execution.update({
      where: { id: executionId },
      data: {
        status: "CANCELLED",
        finishedAt: new Date(),
      },
    });
  }

  close() {
    this.unsubscribe();
  }
}

export default ExecutionService;
