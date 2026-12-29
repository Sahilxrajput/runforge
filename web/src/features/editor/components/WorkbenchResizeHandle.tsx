
"use client";

import { cn } from "@/lib/utils";
import { PanelResizeHandle } from "react-resizable-panels";

interface WorkbenchResizeHandleProps {
    horizontal?: boolean;
}

export default function WorkbenchResizeHandle({
    horizontal = false,
}: WorkbenchResizeHandleProps) {
    return (
        <PanelResizeHandle
            className={cn(
                "group relative flex shrink-0 items-center justify-center bg-border/50 transition-colors hover:bg-primary/30",
                horizontal ? "h-1 w-full cursor-row-resize" : "w-1 cursor-col-resize"
            )}
        >
            <div
                className={cn(
                    "rounded-full bg-muted-foreground/30 transition-colors group-hover:bg-primary",
                    horizontal ? "h-1 w-8" : "h-8 w-1"
                )}
            />
        </PanelResizeHandle>
    );
}
