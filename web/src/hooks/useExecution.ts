"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import api from "@/lib/api";

import type {
  ExecutionOutputEvent,
  ExecutionCompletedEvent,
  ExecutionErrorEvent,
} from "@/lib/socket/socket.types";

import { useWorkspaceSocket } from "@/providers/WorkspaceSocketProvider";

export type ExecutionStatus =
  | "IDLE"
  | "QUEUED"
  | "RUNNING"
  | "COMPLETED"
  | "FAILED"
  | "TIMED_OUT"
  | "CANCELLED";

export interface Execution {
  id: string;
  status: ExecutionStatus;
  stdout: string;
  stderr: string;
  exitCode: number | null;
  durationMs: number | null;
}

interface PendingOutput {
  stdout: string;
  stderr: string;
  completed?: ExecutionCompletedEvent;
}

export function useExecution(workspaceId: string | null) {
  const { socket, isReady } = useWorkspaceSocket();

  const [execution, setExecution] = useState<Execution | null>(null);
  const [error, setError] = useState<string | null>(null);

  const pendingEvents = useRef(new Map<string, PendingOutput>());
  const executionIdRef = useRef<string | null>(null);

  const startExecution = useCallback(
    async (entryPath: string) => {
      if (!workspaceId) {
        throw new Error("Workspace is not running.");
      }

      if (!isReady || !socket?.connected) {
        throw new Error("Workspace socket is not ready.");
      }

      setError(null);

      // Reset the previous execution before starting another.
      setExecution(null);
      executionIdRef.current = null;

      const { data: result } = await api.post(
        `/workspaces/${workspaceId}/executions`,
        { entryPath },
      );

      if (!result.success) {
        throw new Error(result.message ?? "Failed to start execution.");
      }

      const data = result.data;
      const id = data.id as string;

      executionIdRef.current = id;

      const pending = pendingEvents.current.get(id);
      pendingEvents.current.delete(id);

      setExecution({
        id,
        status: pending?.completed?.status ?? data.status,
        stdout: (data.stdout ?? "") + (pending?.stdout ?? ""),
        stderr: (data.stderr ?? "") + (pending?.stderr ?? ""),
        exitCode: pending?.completed?.exitCode ?? data.exitCode ?? null,
        durationMs: pending?.completed?.durationMs ?? data.durationMs ?? null,
      });

      console.log("[Execution] Started:", id);
      console.log("[Execution] Pending events:", pending);

      // Reconcile with the database after the process has had time to finish.
      window.setTimeout(async () => {
        try {
          const { data: latest } = await api.get(
            `/workspaces/${workspaceId}/executions/${id}`,
          );

          if (!latest.success) return;

          const finalData = latest.data;

          setExecution((current) => {
            if (!current || current.id !== id) return current;

            return {
              ...current,
              status: finalData.status,
              stdout: finalData.stdout ?? current.stdout,
              stderr: finalData.stderr ?? current.stderr,
              exitCode: finalData.exitCode ?? null,
              durationMs: finalData.durationMs ?? null,
            };
          });
        } catch (err) {
          console.error("Failed to synchronize execution:", err);
        }
      }, 300);

      return id;
    },
    [workspaceId, socket, isReady],
  );

  const cancelExecution = useCallback(async () => {
    const id = executionIdRef.current;

    if (!workspaceId || !id) return;

    const { data: result } = await api.post(
      `/workspaces/${workspaceId}/executions/${id}/cancel`,
    );

    if (!result.success) {
      throw new Error(result.message ?? "Cancellation failed.");
    }
  }, [workspaceId]);

  const restoreExecution = useCallback(
    async (executionId: string) => {
      if (!workspaceId) return;

      const { data: result } = await api.get(
        `/workspaces/${workspaceId}/executions/${executionId}`,
      );

      if (!result.success) {
        throw new Error(result.message ?? "Failed to restore execution.");
      }

      const data = result.data;

      executionIdRef.current = data.id;

      setExecution({
        id: data.id,
        status: data.status,
        stdout: data.stdout ?? "",
        stderr: data.stderr ?? "",
        exitCode: data.exitCode ?? null,
        durationMs: data.durationMs ?? null,
      });
    },
    [workspaceId],
  );

  const sendInput = useCallback(
    async (value: string) => {
      const executionId = executionIdRef.current;

      if (!workspaceId || !executionId) {
        throw new Error("No active execution.");
      }

      if (execution?.id !== executionId || execution.status !== "RUNNING") {
        throw new Error("Execution is not running.");
      }

      if (!value.trim()) {
        return;
      }

      const { data: result } = await api.post(
        `/workspaces/${workspaceId}/executions/${executionId}/input`,
        {
          data: `${value}\n`,
        },
      );

      if (!result.success) {
        throw new Error(result.message ?? "Failed to send input.");
      }
    },
    [workspaceId, execution],
  );

  useEffect(() => {
    console.log("[Execution] Socket effect:", {
      socketExists: !!socket,
      connected: socket?.connected,
      isReady,
      workspaceId,
    });

    if (!socket || !isReady) return;

    const handleOutput = (payload: ExecutionOutputEvent) => {
      console.log("[Execution] Output event:", payload);

      if (payload.workspaceId !== workspaceId) return;

      const id = payload.executionId;
      if (executionIdRef.current !== id) {
        const pending = pendingEvents.current.get(id) ?? {
          stdout: "",
          stderr: "",
        };

        if (payload.stream === "stderr") {
          pending.stderr += payload.data;
        } else {
          pending.stdout += payload.data;
        }

        pendingEvents.current.set(id, pending);
        return;
      }

      console.log("[Execution] Updating output state:", {
        executionId: payload.executionId,
        currentExecutionId: executionIdRef.current,
        data: payload.data,
      });

      setExecution((current) => {
        if (!current || current.id !== id) return current;

        const stream = payload.stream === "stderr" ? "stderr" : "stdout";

        return {
          ...current,
          [stream]: current[stream] + payload.data,
        };
      });
    };

    const handleCompleted = (payload: ExecutionCompletedEvent) => {
      console.log("[Execution] Completed event:", payload);

      if (payload.workspaceId !== workspaceId) return;

      const id = payload.executionId;

      if (executionIdRef.current !== id) {
        const pending = pendingEvents.current.get(id) ?? {
          stdout: "",
          stderr: "",
        };

        pending.completed = payload;
        pendingEvents.current.set(id, pending);
        return;
      }

      setExecution((current) => {
        if (!current || current.id !== id) return current;

        return {
          ...current,
          status: payload.status,
          exitCode: payload.exitCode,
          durationMs: payload.durationMs,
        };
      });
    };

    const handleError = (payload: ExecutionErrorEvent) => {
      if (payload.workspaceId !== workspaceId) return;
      setError(payload.error);
    };

    socket.on("execution:output", handleOutput);
    socket.on("execution:completed", handleCompleted);
    socket.on("execution:error", handleError);

    return () => {
      socket.off("execution:output", handleOutput);
      socket.off("execution:completed", handleCompleted);
      socket.off("execution:error", handleError);
    };
  }, [socket, isReady, workspaceId]);

  return {
    execution,
    error,
    isReady,
    startExecution,
    cancelExecution,
    restoreExecution,
    sendInput,
  };
}
