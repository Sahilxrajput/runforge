
"use client";

import { useState } from "react";
import { Loader2, Play, Square } from "lucide-react";

import { Button } from "@/components/ui/button";
import { useWorkspace } from "@/stores/workspace";
import { useExecutionContext } from "@/features/execution/providers/ExecutionProvider";

interface RunControlsProps {
    onRun: () => void;
}

export default function RunControls({ onRun }: RunControlsProps) {
    const activePath = useWorkspace((state) => state.activePath);

    const {
        execution,
        error: executionError,
        isReady,
        startExecution,
        cancelExecution,
    } = useExecutionContext();

    const [starting, setStarting] = useState(false);
    const [stopping, setStopping] = useState(false);
    const [localError, setLocalError] = useState<string | null>(null);

    const running =
        execution?.status === "RUNNING" ||
        execution?.status === "QUEUED";

    const error = localError ?? executionError;

    const handleRun = async () => {
        if (!activePath || !isReady || running || starting) return;

        setStarting(true);
        setLocalError(null);

        try {
            onRun();
            await startExecution(activePath);
        } catch (err) {
            setLocalError(
                err instanceof Error
                    ? err.message
                    : "Execution failed.",
            );
        } finally {
            setStarting(false);
        }
    };

    const handleStop = async () => {
        if (stopping) return;

        setStopping(true);
        setLocalError(null);

        try {
            await cancelExecution();
        } catch (err) {
            setLocalError(
                err instanceof Error
                    ? err.message
                    : "Failed to stop execution.",
            );
        } finally {
            setStopping(false);
        }
    };

    return (
        <div className="flex items-center gap-2">
            {error && (
                <span
                    title={error}
                    className="max-w-48 truncate text-xs text-destructive"
                >
                    {error}
                </span>
            )}

            {running ? (
                <Button
                    size="sm"
                    variant="destructive"
                    onClick={handleStop}
                    disabled={stopping}
                >
                    {stopping ? (
                        <Loader2 className="mr-1.5 size-3.5 animate-spin" />
                    ) : (
                        <Square className="mr-1.5 size-3.5" />
                    )}
                    {stopping ? "Stopping..." : "Stop"}
                </Button>
            ) : (
                <Button
                    size="sm"
                    onClick={handleRun}
                    disabled={!activePath || !isReady || starting}
                >
                    {starting ? (
                        <Loader2 className="mr-1.5 size-3.5 animate-spin" />
                    ) : (
                        <Play className="mr-1.5 size-3.5" />
                    )}
                    {starting ? "Starting..." : "Run"}
                </Button>
            )}
        </div>
    );
}
