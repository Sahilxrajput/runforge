"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import { executionService } from "@/features/execution/services/execution.service";
import { useExecutionSocket } from "@/features/execution/hooks/useExecutionSocket";
import { flushFile, useWorkspace } from "@/stores/workspace";

import type {
  Execution,
  ExecutionStatus,
  PendingOutput,
} from "@/features/execution/types/execution.types";

import type {
  ExecutionOutputEvent,
  ExecutionCompletedEvent,
  ExecutionErrorEvent,
} from "@/lib/socket/socket.types";

import { useWorkspaceSocket } from "@/providers/WorkspaceSocketProvider";

function normalizeExecution(data: any): Execution {
  return {
    id: data.id,
    status: data.status as ExecutionStatus,
    stdout: data.stdout ?? "",
    stderr: data.stderr ?? "",
    exitCode: data.exitCode ?? null,
    durationMs: data.durationMs ?? null,
  };
}

export function useExecution(workspaceId: string | null) {
  const { socket } = useWorkspaceSocket();

  const [execution, setExecution] = useState<Execution | null>(null);
  const [error, setError] = useState<string | null>(null);

  const executionIdRef = useRef<string | null>(null);
  const pendingEvents = useRef(new Map<string, PendingOutput>());
  const reconcileTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const requestVersion = useRef(0);

  const bufferEvent = useCallback(
    (id: string, update: (pending: PendingOutput) => void) => {
      const pending = pendingEvents.current.get(id) ?? {
        stdout: "",
        stderr: "",
      };

      update(pending);
      pendingEvents.current.set(id, pending);

      // Prevent old executions from accumulating indefinitely.
      if (pendingEvents.current.size > 10) {
        const oldestId = pendingEvents.current.keys().next().value;

        if (oldestId) {
          pendingEvents.current.delete(oldestId);
        }
      }
    },
    [],
  );

  const handleOutput = useCallback(
    (payload: ExecutionOutputEvent) => {
      const { executionId, stream, data } = payload;

      if (executionIdRef.current !== executionId) {
        bufferEvent(executionId, (pending) => {
          if (stream === "stderr") {
            pending.stderr += data;
          } else {
            pending.stdout += data;
          }
        });

        return;
      }

      setExecution((current) => {
        if (!current || current.id !== executionId) return current;

        const key = stream === "stderr" ? "stderr" : "stdout";

        return {
          ...current,
          [key]: current[key] + data,
        };
      });
    },
    [bufferEvent],
  );

  const handleCompleted = useCallback(
    (payload: ExecutionCompletedEvent) => {
      const { executionId } = payload;

      if (executionIdRef.current !== executionId) {
        bufferEvent(executionId, (pending) => {
          pending.completed = payload;
        });

        return;
      }

      setExecution((current) => {
        if (!current || current.id !== executionId) return current;

        return {
          ...current,
          status: payload.status,
          exitCode: payload.exitCode,
          durationMs: payload.durationMs,
        };
      });
    },
    [bufferEvent],
  );

  const handleError = useCallback((payload: ExecutionErrorEvent) => {
    setError(payload.error);
  }, []);

  const { isReady } = useExecutionSocket({
    workspaceId,
    onOutput: handleOutput,
    onCompleted: handleCompleted,
    onError: handleError,
  });

  const startExecution = useCallback(
    async (entryPath: string) => {
      if (!workspaceId) {
        throw new Error("Workspace is not running.");
      }

      if (!isReady || !socket?.connected) {
        throw new Error("Workspace socket is not ready.");
      }

      const version = ++requestVersion.current;

      if (reconcileTimer.current) {
        clearTimeout(reconcileTimer.current);
        reconcileTimer.current = null;
      }

      setError(null);

      try {
        // Persist the latest editor contents before execution.
        await flushFile(entryPath);

        const workspace = useWorkspace.getState();

        if (
          workspace.saveStatus[entryPath] === "error" ||
          workspace.saveStatus[entryPath] === "unsaved" ||
          workspace.saveStatus[entryPath] === "saving"
        ) {
          throw new Error(
            "Unable to save file. Please resolve the save error before running.",
          );
        }

        if (version !== requestVersion.current) return;

        setExecution(null);
        executionIdRef.current = null;

        const data = await executionService.start(workspaceId, {
          entryPath,
        });

        if (version !== requestVersion.current) return;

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

        reconcileTimer.current = setTimeout(async () => {
          try {
            const latest = await executionService.get(workspaceId, id);

            if (executionIdRef.current !== id) return;

            setExecution((current) => {
              if (!current || current.id !== id) return current;

              return {
                ...current,
                status: latest.status,
                stdout: latest.stdout ?? current.stdout,
                stderr: latest.stderr ?? current.stderr,
                exitCode: latest.exitCode ?? null,
                durationMs: latest.durationMs ?? null,
              };
            });
          } catch (err) {
            console.error("Execution reconciliation failed:", err);
          }
        }, 500);

        return id;
      } catch (err) {
        if (version === requestVersion.current) {
          setError(
            err instanceof Error ? err.message : "Failed to start execution.",
          );
        }

        throw err;
      }
    },
    [workspaceId, socket, isReady],
  );

  const cancelExecution = useCallback(async () => {
    const id = executionIdRef.current;

    if (!workspaceId || !id) return;

    await executionService.cancel(workspaceId, id);
  }, [workspaceId]);

  const restoreExecution = useCallback(
    async (executionId: string) => {
      if (!workspaceId) return;

      const data = await executionService.get(workspaceId, executionId);

      executionIdRef.current = data.id;
      setError(null);
      setExecution(normalizeExecution(data));
    },
    [workspaceId],
  );

  const sendInput = useCallback(
    async (value: string) => {
      const id = executionIdRef.current;

      if (!workspaceId || !id) {
        throw new Error("No active execution.");
      }

      if (execution?.id !== id || execution.status !== "RUNNING") {
        throw new Error("Execution is not running.");
      }

      if (!value.trim()) return;

      await executionService.sendInput(workspaceId, id, {
        data: `${value}\n`,
      });
    },
    [workspaceId, execution],
  );

  useEffect(() => {
    const requestVersionRef = requestVersion;

    return () => {
      requestVersionRef.current++;

      if (reconcileTimer.current) {
        clearTimeout(reconcileTimer.current);
      }
    };
  }, []);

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
