"use client";

import { Play, Square, Loader2 } from "lucide-react";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import { useWorkspace } from "@/stores/workspace";
import { useExecutionContext } from "@/providers/ExecutionProvider";

interface RunControlsProps {
    onRun: () => void;
}

export default function RunControls({ onRun }: RunControlsProps) {
    const activePath = useWorkspace((state) => state.activePath);

    const {
        execution,
        isReady,
        startExecution,
        cancelExecution,
    } = useExecutionContext();

    const [loading, setLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);

    const running =
        execution?.status === "RUNNING" ||
        execution?.status === "QUEUED";

    const handleRun = async () => {
        if (!activePath || !isReady || running) return;

        onRun();

        setLoading(true);
        setError(null);

        try {
            await startExecution(activePath);
        } catch (err) {
            setError(
                err instanceof Error ? err.message : "Execution failed.",
            );
        } finally {
            setLoading(false);
        }
    };

    const handleStop = async () => {
        try {
            await cancelExecution();
        } catch (err) {
            setError(
                err instanceof Error ? err.message : "Failed to stop execution.",
            );
        }
    };

    return (
        <div className="flex items-center gap-2">
            {error && (
                <span className="max-w-48 truncate text-xs text-destructive">
                    {error}
                </span>
            )}

            {running ? (
                <Button
                    size="sm"
                    variant="destructive"
                    onClick={handleStop}
                >
                    <Square className="mr-1.5 size-3.5" />
                    Stop
                </Button>
            ) : (
                <Button
                    size="sm"
                    onClick={handleRun}
                    disabled={!activePath || !isReady || loading}
                >
                    {loading ? (
                        <Loader2 className="mr-1.5 size-3.5 animate-spin" />
                    ) : (
                        <Play className="mr-1.5 size-3.5" />
                    )}
                    Run
                </Button>
            )}
        </div>
    );
}