"use client";

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type RefObject,
} from "react";

import { Terminal as XTerm } from "@xterm/xterm";
import { FitAddon } from "@xterm/addon-fit";

import { useWorkspaceSocket } from "@/providers/WorkspaceSocketProvider";

interface TerminalEvent {
  workspaceId?: string;
  terminalId?: string;
  data?: string;
  error?: string;
  message?: string;
  exitCode?: number;
  signal?: string;
}

export type TerminalStatus =
  | "waiting"
  | "connecting"
  | "starting"
  | "connected"
  | "disconnected"
  | "error";

interface UseTerminalOptions {
  workspaceId: string | null;
  visible: boolean;
  host: RefObject<HTMLDivElement | null>;
}

export function useTerminal({
  workspaceId,
  visible,
  host,
}: UseTerminalOptions) {
  const term = useRef<XTerm | null>(null);
  const fitAddon = useRef<FitAddon | null>(null);

  const terminalIdRef = useRef<string | null>(null);
  const startedRef = useRef(false);
  const startingRef = useRef(false);
  const previousWorkspaceId = useRef(workspaceId);

  const [status, setStatus] = useState<TerminalStatus>("waiting");
  const [error, setError] = useState<string | null>(null);

  const { socket, isReady, status: socketStatus } = useWorkspaceSocket();

  const focus = useCallback(() => {
    term.current?.focus();
  }, []);

  const clear = useCallback(() => {
    term.current?.clear();
  }, []);

  const fit = useCallback(() => {
    try {
      fitAddon.current?.fit();
    } catch {
      // Ignore fit errors when the terminal is hidden.
    }
  }, []);

  // Initialize XTerm.
  useEffect(() => {
    const element = host.current;
    if (!element) return;

    const xterm = new XTerm({
      cursorBlink: true,
      convertEol: true,
      fontFamily: 'ui-monospace, "JetBrains Mono", Menlo, Consolas, monospace',
      fontSize: 13,
      lineHeight: 1.35,
      scrollback: 5000,
      theme: {
        background: "#121418",
        foreground: "#d7dae0",
        cursor: "#6ea8fe",
        selectionBackground: "#2f3b52",
        red: "#e5646e",
        green: "#a5d68a",
        blue: "#6ea8fe",
      },
    });

    const fit = new FitAddon();

    xterm.loadAddon(fit);
    xterm.open(element);

    term.current = xterm;
    fitAddon.current = fit;

    const observer = new ResizeObserver(() => {
      if (element.clientHeight <= 30) return;

      try {
        fit.fit();
      } catch {
        // Ignore resize errors.
      }
    });

    observer.observe(element);

    requestAnimationFrame(() => {
      try {
        fit.fit();
      } catch {
        // Dimensions may not be available yet.
      }
    });

    return () => {
      observer.disconnect();
      xterm.dispose();

      if (term.current === xterm) {
        term.current = null;
        fitAddon.current = null;
      }
    };
  }, [host]);

  // Fit and focus when the terminal becomes visible.
  useEffect(() => {
    if (!visible) return;

    const frame = requestAnimationFrame(() => {
      fit();
      focus();
    });

    return () => cancelAnimationFrame(frame);
  }, [visible, fit, focus]);

  // Reset state when switching workspaces.
  useEffect(() => {
    if (previousWorkspaceId.current === workspaceId) return;

    previousWorkspaceId.current = workspaceId;

    terminalIdRef.current = null;
    startedRef.current = false;
    startingRef.current = false;

    setError(null);
    setStatus(workspaceId ? "connecting" : "waiting");

    term.current?.reset();

    if (!workspaceId) {
      term.current?.writeln("\x1b[90mWaiting for workspace to start...\x1b[0m");
    }
  }, [workspaceId]);

  // Reflect shared socket state.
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

  // Start the PTY and manage socket events.
  useEffect(() => {
    const xterm = term.current;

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

      try {
        fitAddon.current?.fit();
      } catch {
        // Use fallback dimensions.
      }

      socket.emit("terminal:start", {
        workspaceId,
        terminalId,
        cols: xterm.cols || 80,
        rows: xterm.rows || 24,
      });
    };

    const handleStarted = (payload: TerminalEvent) => {
      if (
        disposed ||
        payload.workspaceId !== workspaceId ||
        payload.terminalId !== terminalIdRef.current
      ) {
        return;
      }

      startingRef.current = false;
      startedRef.current = true;

      setStatus("connected");
      setError(null);

      xterm.writeln("\x1b[32mTerminal connected.\x1b[0m\r\n");

      try {
        fitAddon.current?.fit();

        socket.emit("terminal:resize", {
          workspaceId,
          terminalId: terminalIdRef.current,
          cols: xterm.cols,
          rows: xterm.rows,
        });
      } catch {
        // Ignore resize errors.
      }
    };

    const handleOutput = (payload: TerminalEvent) => {
      if (
        disposed ||
        payload.workspaceId !== workspaceId ||
        payload.terminalId !== terminalIdRef.current
      ) {
        return;
      }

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
      if (
        disposed ||
        payload.workspaceId !== workspaceId ||
        payload.terminalId !== terminalIdRef.current
      ) {
        return;
      }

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

          fitAddon.current?.fit();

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

      // Preserve the terminal ID for reconnection.
      startedRef.current = false;
      startingRef.current = false;

      setStatus("disconnected");

      xterm.writeln("\r\n\x1b[33mConnection lost. Reconnecting...\x1b[0m");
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

    // Defer startup by one animation frame.
    // This prevents React Strict Mode's immediate effect
    // cleanup from emitting a duplicate terminal:start.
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

      // Do not stop the PTY during effect cleanup.
    };
  }, [workspaceId, socket, isReady]);

  return {
    status,
    error,
    isReady,
    clear,
    focus,
    fit,
  };
}
