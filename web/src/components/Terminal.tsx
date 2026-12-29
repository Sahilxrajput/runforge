"use client";

import { useRef } from "react";

import { useTerminal } from "@/hooks/useTerminal";

interface TerminalProps {
    visible: boolean;
    workspaceId: string | null;
}

export default function Terminal({
    visible,
    workspaceId,
}: TerminalProps) {
    const host = useRef<HTMLDivElement>(null);

    const {
        status,
        error,
    } = useTerminal({
        workspaceId,
        visible,
        host,
    });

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
