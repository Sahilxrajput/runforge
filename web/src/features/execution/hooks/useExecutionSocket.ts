"use client";

import { useEffect } from "react";

import { useWorkspaceSocket } from "@/providers/WorkspaceSocketProvider";

import type {
  ExecutionOutputEvent,
  ExecutionCompletedEvent,
  ExecutionErrorEvent,
} from "@/lib/socket/socket.types";

interface UseExecutionSocketProps {
  workspaceId: string | null;
  onOutput: (payload: ExecutionOutputEvent) => void;
  onCompleted: (payload: ExecutionCompletedEvent) => void;
  onError: (payload: ExecutionErrorEvent) => void;
}

export function useExecutionSocket({
  workspaceId,
  onOutput,
  onCompleted,
  onError,
}: UseExecutionSocketProps) {
  const { socket, isReady } = useWorkspaceSocket();

  useEffect(() => {
    if (!socket || !isReady || !workspaceId) return;

    const handleOutput = (payload: ExecutionOutputEvent) => {
      if (payload.workspaceId !== workspaceId) return;
      onOutput(payload);
    };

    const handleCompleted = (payload: ExecutionCompletedEvent) => {
      if (payload.workspaceId !== workspaceId) return;
      onCompleted(payload);
    };

    const handleError = (payload: ExecutionErrorEvent) => {
      if (payload.workspaceId !== workspaceId) return;
      onError(payload);
    };

    socket.on("execution:output", handleOutput);
    socket.on("execution:completed", handleCompleted);
    socket.on("execution:error", handleError);

    return () => {
      socket.off("execution:output", handleOutput);
      socket.off("execution:completed", handleCompleted);
      socket.off("execution:error", handleError);
    };
  }, [socket, isReady, workspaceId, onOutput, onCompleted, onError]);

  return { isReady };
}
