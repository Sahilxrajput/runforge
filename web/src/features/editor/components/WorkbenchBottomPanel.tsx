"use client";

import { ChevronDown } from "lucide-react";
import Terminal from "@/features/terminal/components/Terminal";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import ExecutionOutput from "@/features/execution/components/ExecutionOutput";

interface WorkbenchBottomPanelProps {
    activeTab: "terminal" | "output";
    onTabChange: (tab: "terminal" | "output") => void;
    terminalOpen: boolean;
    workspaceId: string | null;
    onHide: () => void;
}

export default function WorkbenchBottomPanel({
    activeTab,
    onTabChange,
    terminalOpen,
    workspaceId,
    onHide,
}: WorkbenchBottomPanelProps) {
    return (
        <section className="flex h-full min-h-0 flex-col bg-panel">
            <header className="flex h-9 shrink-0 items-center justify-between border-b border-border pr-2 pl-4">
                <div className="flex h-full items-center gap-4">
                    <button
                        onClick={() => onTabChange("terminal")}
                        className={cn(
                            "relative flex h-full items-center gap-2 text-[11px] font-semibold tracking-wider uppercase",
                            activeTab === "terminal"
                                ? "text-foreground"
                                : "text-muted-foreground hover:text-foreground"
                        )}
                    >
                        Terminal

                        {workspaceId && (
                            <span className="size-1.5 rounded-full bg-green-500" />
                        )}

                        {activeTab === "terminal" && (
                            <span className="absolute inset-x-0 bottom-0 h-0.5 bg-primary" />
                        )}
                    </button>

                    <button
                        onClick={() => onTabChange("output")}
                        className={cn(
                            "relative flex h-full items-center text-[11px] font-semibold tracking-wider uppercase",
                            activeTab === "output"
                                ? "text-foreground"
                                : "text-muted-foreground hover:text-foreground"
                        )}
                    >
                        Output

                        {activeTab === "output" && (
                            <span className="absolute inset-x-0 bottom-0 h-0.5 bg-primary" />
                        )}
                    </button>
                </div>

                <Button
                    size="icon"
                    variant="ghost"
                    aria-label="Hide bottom panel"
                    onClick={onHide}
                >
                    <ChevronDown className="size-4" />
                </Button>
            </header>

            {/* Keep Terminal mounted while switching tabs to preserve its PTY. */}
            <div
                className={cn(
                    "min-h-0 flex-1 pb-2 pl-4",
                    activeTab !== "terminal" && "hidden"
                )}
            >
                <Terminal
                    visible={terminalOpen && activeTab === "terminal"}
                    workspaceId={workspaceId}
                />
            </div>

            <div
                className={cn(
                    "min-h-0 flex-1",
                    activeTab !== "output" && "hidden"
                )}
            >
                {workspaceId ? (
                    <ExecutionOutput/>
                ) : (
                    <div className="flex h-full items-center justify-center text-xs text-muted-foreground">
                        Start your workspace to run files.
                    </div>
                )}
            </div>
        </section>
    );
}
