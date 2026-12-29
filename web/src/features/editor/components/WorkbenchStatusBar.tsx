
"use client";

import { PanelBottom } from "lucide-react";
import { Button } from "@/components/ui/button";
import { languageFor } from "@/lib/languages";

interface WorkbenchStatusBarProps {
    activePath: string | null;
    cursor: { line: number; column: number };
    saveStatus?: string;
    workspaceStatus: string | null;
    terminalOpen: boolean;
    onToggleTerminal: () => void;
}

const STATUS_LABEL: Record<string, string> = {
    unsaved: "Unsaved",
    saving: "Saving…",
    error: "Save failed",
};

export default function WorkbenchStatusBar({
    activePath,
    cursor,
    saveStatus,
    workspaceStatus,
    terminalOpen,
    onToggleTerminal,
}: WorkbenchStatusBarProps) {
    return (
        <footer className="flex h-7 shrink-0 items-center justify-between border-t border-border bg-panel px-3 text-xs text-muted">
            <Button
                variant="ghost"
                size="sm"
                className="h-6 gap-1.5 px-1.5 text-xs"
                onClick={onToggleTerminal}
            >
                <PanelBottom className="size-3.5" />
                {terminalOpen ? "Hide" : "Show"} terminal
            </Button>

            <div className="flex items-center gap-5">
                {workspaceStatus && <span>{workspaceStatus}</span>}

                {activePath && (
                    <>
                        <span>
                            Ln {cursor.line}, Col {cursor.column}
                        </span>

                        <span>UTF-8</span>

                        <span>
                            {saveStatus ? STATUS_LABEL[saveStatus] ?? "Saved" : "Saved"}
                        </span>

                        <span>{languageFor(activePath).label}</span>
                    </>
                )}
            </div>
        </footer>
    );
}
