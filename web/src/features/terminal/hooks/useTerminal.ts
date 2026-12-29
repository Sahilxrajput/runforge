"use client";

import { useEffect, useState } from "react";

import { useTerminalInstance } from "@/features/terminal/hooks/useTerminalInstance";
import { useTerminalSocket } from "@/features/terminal/hooks/useTerminalSocket";

import type {
  TerminalStatus,
  UseTerminalOptions,
} from "@/features/terminal/types/terminal.types";

import { TERMINAL_MESSAGES } from "@/features/terminal/utils/terminal.constants";

import { useWorkspaceSocket } from "@/providers/WorkspaceSocketProvider";

export function useTerminal({
  workspaceId,
  visible,
  host,
}: UseTerminalOptions) {
  const [status, setStatus] = useState<TerminalStatus>("waiting");
  const [error, setError] = useState<string | null>(null);

  const { terminal, focus, clear, reset, fit } = useTerminalInstance({ host });

  const { status: socketStatus } = useWorkspaceSocket();

  // Reset when switching workspaces.
  useEffect(() => {
    setError(null);
    setStatus(workspaceId ? "connecting" : "waiting");

    reset();

    if (!workspaceId) {
      terminal.current?.writeln(TERMINAL_MESSAGES.waiting);
    }
  }, [workspaceId, reset, terminal]);

  // Reflect socket connection state.
  useEffect(() => {
    if (!workspaceId) {
      setStatus("waiting");
      return;
    }

    if (socketStatus === "connecting") {
      setStatus("connecting");
    } else if (socketStatus === "disconnected") {
      setStatus("disconnected");
    } else if (socketStatus === "error") {
      setStatus("error");
    }
  }, [workspaceId, socketStatus]);

  // Fit and focus when the terminal becomes visible.
  useEffect(() => {
    if (!visible) return;

    const frame = requestAnimationFrame(() => {
      fit();
      focus();
    });

    return () => cancelAnimationFrame(frame);
  }, [visible, fit, focus]);

  useTerminalSocket({
    workspaceId,
    terminal,
    fit,
    setStatus,
    setError,
  });

  return {
    status,
    error,
    focus,
    clear,
    fit,
  };
}
