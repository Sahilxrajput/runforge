"use client";

import { useEffect, useRef, type RefObject } from "react";
import type { Dispatch, SetStateAction } from "react";

import type { Terminal as XTerm } from "@xterm/xterm";

import { useWorkspaceSocket } from "@/providers/WorkspaceSocketProvider";

import type {
  TerminalEvent,
  TerminalStatus,
} from "@/features/terminal/types/terminal.types";

import { TERMINAL_MESSAGES } from "@/features/terminal/utils/terminal.constants";

interface UseTerminalSocketOptions {
  workspaceId: string | null;
  terminal: RefObject<XTerm | null>;
  fit: () => void;
  setStatus: Dispatch<SetStateAction<TerminalStatus>>;
  setError: Dispatch<SetStateAction<string | null>>;
}

export function useTerminalSocket({
  workspaceId,
  terminal,
  fit,
  setStatus,
  setError,
}: UseTerminalSocketOptions) {
  const { socket, isReady } = useWorkspaceSocket();

  const terminalIdRef = useRef<string | null>(null);
  const startedRef = useRef(false);
  const startingRef = useRef(false);
  const previousWorkspaceId = useRef(workspaceId);

  useEffect(() => {
    if (previousWorkspaceId.current === workspaceId) return;

    previousWorkspaceId.current = workspaceId;

    terminalIdRef.current = null;
    startedRef.current = false;
    startingRef.current = false;
  }, [workspaceId]);

  useEffect(() => {
    const xterm = terminal.current;

    if (!workspaceId || !socket || !isReady || !xterm) {
      return;
    }

    let disposed = false;
    let startFrame = 0;

    const startTerminal = () => {
      if (
        disposed ||
        startedRef.current ||
        startingRef.current ||
        !socket.connected
      ) {
        return;
      }

      startingRef.current = true;

      const terminalId = terminalIdRef.current ?? crypto.randomUUID();

      terminalIdRef.current = terminalId;

      setStatus("starting");
      setError(null);

      fit();

      socket.emit("terminal:start", {
        workspaceId,
        terminalId,
        cols: xterm.cols || 80,
        rows: xterm.rows || 24,
      });
    };

    const isCurrentTerminal = (payload: TerminalEvent) =>
      !disposed &&
      payload.workspaceId === workspaceId &&
      payload.terminalId === terminalIdRef.current;

    const handleStarted = (payload: TerminalEvent) => {
      if (!isCurrentTerminal(payload)) return;

      startingRef.current = false;
      startedRef.current = true;

      setStatus("connected");
      setError(null);

      xterm.writeln(TERMINAL_MESSAGES.connected);

      fit();

      socket.emit("terminal:resize", {
        workspaceId,
        terminalId: terminalIdRef.current,
        cols: xterm.cols,
        rows: xterm.rows,
      });
    };

    const handleOutput = (payload: TerminalEvent) => {
      if (!isCurrentTerminal(payload)) return;

      if (typeof payload.data === "string") {
        xterm.write(payload.data);
      }
    };

    const handleError = (payload: TerminalEvent) => {
      if (
        disposed ||
        (payload.workspaceId && payload.workspaceId !== workspaceId) ||
        (payload.terminalId && payload.terminalId !== terminalIdRef.current)
      ) {
        return;
      }

      startingRef.current = false;
      startedRef.current = false;

      const message =
        payload.message ?? payload.error ?? "Unknown terminal error";

      setStatus("error");
      setError(message);

      xterm.writeln(`\r\n\x1b[31mTerminal error: ${message}\x1b[0m`);
    };

    const handleExit = (payload: TerminalEvent) => {
      if (!isCurrentTerminal(payload)) return;

      startingRef.current = false;
      startedRef.current = false;

      setStatus("disconnected");

      const code =
        typeof payload.exitCode === "number" ? payload.exitCode : "unknown";

      xterm.writeln(`\r\n\x1b[90mProcess exited (code: ${code}).\x1b[0m`);
    };

    const handleConnect = () => {
      if (disposed) return;

      if (startedRef.current && terminalIdRef.current) {
        setStatus("connected");

        requestAnimationFrame(() => {
          if (disposed) return;

          fit();

          socket.emit("terminal:resize", {
            workspaceId,
            terminalId: terminalIdRef.current,
            cols: xterm.cols,
            rows: xterm.rows,
          });
        });

        return;
      }

      startTerminal();
    };

    const handleDisconnect = () => {
      if (disposed) return;

      startedRef.current = false;
      startingRef.current = false;

      setStatus("disconnected");

      xterm.writeln(TERMINAL_MESSAGES.reconnecting);
    };

    const handleConnectError = (err: Error) => {
      if (disposed) return;

      setStatus("error");
      setError(err.message);
    };

    socket.on("terminal:started", handleStarted);
    socket.on("terminal:output", handleOutput);
    socket.on("terminal:error", handleError);
    socket.on("terminal:exit", handleExit);

    socket.on("disconnect", handleDisconnect);
    socket.on("connect_error", handleConnectError);
    socket.on("connect", handleConnect);

    const inputDisposable = xterm.onData((data) => {
      if (!startedRef.current || !socket.connected || !terminalIdRef.current) {
        return;
      }

      socket.emit("terminal:input", {
        workspaceId,
        terminalId: terminalIdRef.current,
        data,
      });
    });

    const resizeDisposable = xterm.onResize(({ cols, rows }) => {
      if (!startedRef.current || !socket.connected || !terminalIdRef.current) {
        return;
      }

      socket.emit("terminal:resize", {
        workspaceId,
        terminalId: terminalIdRef.current,
        cols,
        rows,
      });
    });

    if (socket.connected) {
      startFrame = requestAnimationFrame(startTerminal);
    }

    return () => {
      disposed = true;
      cancelAnimationFrame(startFrame);

      inputDisposable.dispose();
      resizeDisposable.dispose();

      socket.off("terminal:started", handleStarted);
      socket.off("terminal:output", handleOutput);
      socket.off("terminal:error", handleError);
      socket.off("terminal:exit", handleExit);

      socket.off("disconnect", handleDisconnect);
      socket.off("connect_error", handleConnectError);
      socket.off("connect", handleConnect);

      // Keep the PTY alive during effect cleanup.
    };
  }, [workspaceId, socket, isReady, terminal, fit, setStatus, setError]);
}
