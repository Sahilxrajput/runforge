"use client";

import { useWorkspaceSocket } from "@/providers/WorkspaceSocketProvider";
import { FitAddon } from "@xterm/addon-fit";
import { Terminal as XTerm } from "@xterm/xterm";
import "@xterm/xterm/css/xterm.css";

import { useCallback, useEffect, useRef, useState } from "react";
// import { useWorkspaceSocket } from "@/hooks/useWorkspaceSocket";

interface TerminalProps {
    visible: boolean;
    workspaceId: string | null;
}

interface TerminalEvent {
    workspaceId?: string;
    terminalId?: string;
    data?: string;
    error?: string;
    message?: string;
    exitCode?: number;
    signal?: string;
}

type ConnectionStatus =
    | "waiting"
    | "connecting"
    | "starting"
    | "connected"
    | "disconnected"
    | "error";

export default function Terminal({
    visible,
    workspaceId,
}: TerminalProps) {
    const host = useRef<HTMLDivElement>(null);
    const term = useRef<XTerm | null>(null);
    const fitAddon = useRef<FitAddon | null>(null);

    const terminalIdRef = useRef<string | null>(null);
    const startedRef = useRef(false);
    const startingRef = useRef(false);

    const [status, setStatus] =
        useState<ConnectionStatus>("waiting");

    const [error, setError] = useState<string | null>(null);

    const {
        socket,
        isReady,
        status: socketStatus,
    } = useWorkspaceSocket();

    const write = useCallback((value: string) => {
        term.current?.write(value);
    }, []);

    // useEffect(() => {
    //     console.log("[Terminal Debug]", {
    //         workspaceId,
    //         socketConnected: socket?.connected,
    //         isReady,
    //         socketStatus,
    //     });
    // }, [workspaceId, socket, isReady, socketStatus]);

    // Initialize xterm exactly once.
    useEffect(() => {
        const element = host.current;
        if (!element) return;

        const xterm = new XTerm({
            cursorBlink: true,
            convertEol: true,
            fontFamily:
                'ui-monospace, "JetBrains Mono", Menlo, Consolas, monospace',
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
                // Ignore fit errors while resizing.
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

            term.current = null;
            fitAddon.current = null;
        };
    }, []);

    // Keep the terminal fitted and focused when shown.
    useEffect(() => {
        if (!visible) return;

        const frame = requestAnimationFrame(() => {
            try {
                fitAddon.current?.fit();
            } catch {
                // Ignore hidden-panel fit errors.
            }

            term.current?.focus();
        });

        return () => cancelAnimationFrame(frame);
    }, [visible]);

    // Reset when the workspace is unavailable.
    useEffect(() => {
        const xterm = term.current;

        if (workspaceId) return;

        terminalIdRef.current = null;
        startedRef.current = false;
        startingRef.current = false;

        setStatus("waiting");
        setError(null);

        if (xterm) {
            xterm.reset();
            xterm.writeln(
                "\x1b[90mWaiting for workspace to start...\x1b[0m",
            );
        }
    }, [workspaceId]);

    // Reflect shared socket connection state.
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

    // Start the PTY after the shared socket has joined the workspace room.
    useEffect(() => {
        const xterm = term.current;

        if (!workspaceId || !socket || !isReady || !xterm) {
            return;
        }

        let disposed = false;

        const startTerminal = async () => {
            if (
                disposed ||
                startedRef.current ||
                startingRef.current ||
                !socket.connected
            ) {
                return;
            }

            startingRef.current = true;

            try {
                const terminalId =
                    terminalIdRef.current ?? crypto.randomUUID();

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
            } catch (err) {
                startingRef.current = false;

                const message =
                    err instanceof Error
                        ? err.message
                        : "Failed to start terminal.";

                setStatus("error");
                setError(message);
            }
        };

        const handleStarted = (payload: TerminalEvent) => {
            if (
                disposed ||
                payload?.workspaceId !== workspaceId ||
                payload?.terminalId !== terminalIdRef.current
            ) {
                return;
            }

            startingRef.current = false;
            startedRef.current = true;

            setStatus("connected");
            setError(null);

            xterm.writeln(
                "\x1b[32mTerminal connected.\x1b[0m\r\n",
            );

            try {
                fitAddon.current?.fit();

                socket.emit("terminal:resize", {
                    workspaceId,
                    terminalId: terminalIdRef.current,
                    cols: xterm.cols,
                    rows: xterm.rows,
                });
            } catch {
                // Ignore resize errors until dimensions are available.
            }
        };

        const handleOutput = (payload: TerminalEvent) => {
            if (
                disposed ||
                payload?.workspaceId !== workspaceId ||
                payload?.terminalId !== terminalIdRef.current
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
                (payload.workspaceId &&
                    payload.workspaceId !== workspaceId) ||
                (payload.terminalId &&
                    payload.terminalId !== terminalIdRef.current)
            ) {
                return;
            }

            startingRef.current = false;
            startedRef.current = false;

            const message =
                payload.message ??
                payload.error ??
                "Unknown terminal error";

            setStatus("error");
            setError(message);

            xterm.writeln(
                `\r\n\x1b[31mTerminal error: ${message}\x1b[0m`,
            );
        };

        const handleExit = (payload: TerminalEvent) => {
            if (
                disposed ||
                payload?.workspaceId !== workspaceId ||
                payload?.terminalId !== terminalIdRef.current
            ) {
                return;
            }

            startingRef.current = false;
            startedRef.current = false;

            setStatus("disconnected");

            const code =
                typeof payload.exitCode === "number"
                    ? payload.exitCode
                    : "unknown";

            xterm.writeln(
                `\r\n\x1b[90mProcess exited (code: ${code}).\x1b[0m`,
            );
        };

        const handleConnect = () => {
            if (disposed) return;

            if (startedRef.current && terminalIdRef.current) {
                setStatus("connected");

                requestAnimationFrame(() => {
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
                });

                return;
            }

            void startTerminal();
        };

        const handleDisconnect = () => {
            if (disposed) return;

            setStatus("disconnected");
            xterm.writeln(
                "\r\n\x1b[33mConnection lost. Reconnecting...\x1b[0m",
            );
        };

        const handleConnectError = (err: Error) => {
            if (disposed) return;

            setStatus("error");
            setError(err.message);

            xterm.writeln(
                `\r\n\x1b[31mConnection error: ${err.message}\x1b[0m`,
            );
        };

        // Register listeners before starting the PTY.
        socket.on("terminal:started", handleStarted);
        socket.on("terminal:output", handleOutput);
        socket.on("terminal:error", handleError);
        socket.on("terminal:exit", handleExit);

        socket.on("disconnect", handleDisconnect);
        socket.on("connect_error", handleConnectError);

        const inputDisposable = xterm.onData((data) => {
            if (
                !startedRef.current ||
                !socket.connected ||
                !terminalIdRef.current
            ) {
                return;
            }

            socket.emit("terminal:input", {
                workspaceId,
                terminalId: terminalIdRef.current,
                data,
            });
        });

        const resizeDisposable = xterm.onResize(({ cols, rows }) => {
            if (
                !startedRef.current ||
                !socket.connected ||
                !terminalIdRef.current
            ) {
                return;
            }

            socket.emit("terminal:resize", {
                workspaceId,
                terminalId: terminalIdRef.current,
                cols,
                rows,
            });
        });

        socket.on("connect", handleConnect);

        if (socket.connected) {
            void startTerminal();
        }

        return () => {
            disposed = true;

            inputDisposable.dispose();
            resizeDisposable.dispose();

            socket.off("terminal:started", handleStarted);
            socket.off("terminal:output", handleOutput);
            socket.off("terminal:error", handleError);
            socket.off("terminal:exit", handleExit);

            socket.off("disconnect", handleDisconnect);
            socket.off("connect_error", handleConnectError);
            socket.off("connect", handleConnect);

            // Only stop the PTY when the socket is still connected.
            if (socket.connected && terminalIdRef.current) {
                socket.emit("terminal:stop", {
                    workspaceId,
                    terminalId: terminalIdRef.current,
                });

                startedRef.current = false;
                startingRef.current = false;
                terminalIdRef.current = null;
            }

            // If disconnected, preserve the terminal ID and state.
            // The existing Agent session may still be alive.
        };

    }, [workspaceId, socket, isReady]);

    return (
        <div className="relative h-full w-full overflow-hidden">
            <div
                ref={host}
                className="h-full w-full overflow-hidden"
            />

            {status !== "connected" && (
                <div className="pointer-events-none absolute right-3 top-2 flex items-center gap-2 rounded bg-black/70 px-2 py-1 text-[10px] text-white">
                    <span
                        className={
                            status === "error"
                                ? "size-1.5 rounded-full bg-red-500"
                                : status === "disconnected"
                                    ? "size-1.5 rounded-full bg-yellow-500"
                                    : "size-1.5 animate-pulse rounded-full bg-blue-400"
                        }
                    />

                    {status === "waiting" && "Waiting for workspace"}
                    {status === "connecting" && "Connecting"}
                    {status === "starting" && "Starting terminal"}
                    {status === "disconnected" && "Disconnected"}
                    {status === "error" && "Terminal error"}
                </div>
            )}

            {error && (
                <div className="absolute bottom-2 left-2 right-2 rounded border border-red-500/30 bg-red-950/90 px-3 py-2 text-xs text-red-200">
                    {error}
                </div>
            )}
        </div>
    );
}
