
"use client";

import { Home, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import RunControls from "@/components/RunControls";

interface WorkbenchHeaderProps {
    projectName: string;
    initializing: boolean;
    workspaceStatus: string | null;
    workspaceError: string | null;
    onGoBack: () => void;
    onRetry: () => void;
    onRun: () => void;
    canRun: boolean;
}

export default function WorkbenchHeader({
    projectName,
    initializing,
    workspaceStatus,
    workspaceError,
    onGoBack,
    onRetry,
    onRun,
    canRun,
}: WorkbenchHeaderProps) {
    return (
        <header className="flex h-12 shrink-0 items-center justify-between border-b px-3">
            <div className="flex min-w-0 items-center gap-3">
                <Button
                    variant="destructive"
                    size="icon-lg"
                    className="size-7"
                    onClick={onGoBack}
                    aria-label="Back to projects"
                    title="Back to projects"
                >
                    <Home className="size-4" />
                </Button>

                <span className="truncate text-sm font-medium">
                    {projectName}
                </span>

                {initializing && (
                    <span className="flex items-center gap-2 text-xs text-muted-foreground">
                        <Loader2 className="size-3.5 animate-spin" />
                        Starting workspace. Waiting for container and Agent…
                    </span>
                )}

                {!initializing && workspaceError && (
                    <span className="text-xs text-destructive">
                        Workspace failed: {workspaceError}
                    </span>
                )}

                {!initializing && !workspaceError && workspaceStatus === "RUNNING" && (
                    <span className="flex items-center gap-2 text-xs text-muted-foreground">
                        <span className="size-2 rounded-full bg-green-500" />
                        Workspace running
                    </span>
                )}
            </div>

            <div className="flex items-center gap-2">
                {workspaceError && (
                    <Button
                        variant="ghost"
                        size="sm"
                        className="h-7"
                        onClick={onRetry}
                    >
                        Retry
                    </Button>
                )}

                {canRun && <RunControls onRun={onRun} />}
            </div>
        </header>
    );
}
