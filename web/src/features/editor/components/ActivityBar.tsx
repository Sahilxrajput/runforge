"use client";

import { Files, SquareTerminal } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Tooltip } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";

interface ActivityBarProps {
    sidebarOpen: boolean;
    terminalOpen: boolean;
    onToggleSidebar: () => void;
    onToggleTerminal: () => void;
}

export default function ActivityBar({
    sidebarOpen,
    terminalOpen,
    onToggleSidebar,
    onToggleTerminal,
}: ActivityBarProps) {
    const activities = [
        {
            label: "Explorer (Ctrl+B)",
            icon: Files,
            active: sidebarOpen,
            onClick: onToggleSidebar,
        },
        {
            label: "Terminal (Ctrl+`)",
            icon: SquareTerminal,
            active: terminalOpen,
            onClick: onToggleTerminal,
        },
    ];

    return (
        <aside className="flex w-12 shrink-0 flex-col items-center gap-2 border-r border-border bg-panel py-2">
            {activities.map(({ label, icon: Icon, active, onClick }) => (
                <Tooltip key={label} label={label} side="right">
                    <Button
                        size="icon"
                        variant="ghost"
                        className={cn(
                            "size-9",
                            active && "text-foreground"
                        )}
                        aria-label={label}
                        aria-pressed={active}
                        onClick={onClick}
                    >
                        <Icon
                            className="size-5"
                            strokeWidth={1.6}
                        />
                    </Button>
                </Tooltip>
            ))}
        </aside>
    );
}