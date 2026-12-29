
"use client";

import { useEffect } from "react";
import type { ImperativePanelHandle } from "react-resizable-panels";

import { flushFile, useWorkspace } from "@/stores/workspace";

interface UseWorkbenchShortcutsProps {
    sidebar: React.RefObject<ImperativePanelHandle | null>;
    terminal: React.RefObject<ImperativePanelHandle | null>;
}

function toggle(panel: ImperativePanelHandle | null) {
    if (!panel) return;

    if (panel.isCollapsed()) {
        panel.expand(15);
    } else {
        panel.collapse();
    }
}

export function useWorkbenchShortcuts({
    sidebar,
    terminal,
}: UseWorkbenchShortcutsProps) {
    useEffect(() => {
        const onKey = (event: KeyboardEvent) => {
            const mod = event.ctrlKey || event.metaKey;

            if (!mod) return;

            if (event.code === "KeyB") {
                toggle(sidebar.current);
            } else if (
                event.code === "Backquote" ||
                event.code === "KeyJ"
            ) {
                toggle(terminal.current);
            } else if (event.code === "KeyS") {
                const path = useWorkspace.getState().activePath;

                if (path) {
                    void flushFile(path);
                }
            } else {
                return;
            }

            event.preventDefault();
            event.stopPropagation();
        };

        window.addEventListener("keydown", onKey, true);

        return () => {
            window.removeEventListener("keydown", onKey, true);
        };
    }, [sidebar, terminal]);
}
