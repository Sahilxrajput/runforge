"use client";

import { ChevronDown, Files, PanelBottom, SquareTerminal } from "lucide-react";
import { useParams } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import {
    Panel,
    PanelGroup,
    PanelResizeHandle,
    type ImperativePanelHandle,
} from "react-resizable-panels";
import "@/lib/monaco";
import EditorArea from "@/components/EditorArea";
import Explorer from "@/components/Explorer";
import Terminal from "@/components/Terminal";
import { Button } from "@/components/ui/button";
import { Tooltip, TooltipProvider } from "@/components/ui/tooltip";
import { languageFor } from "@/lib/languages";
import { cn } from "@/lib/utils";
import { useFiles } from "@/store/files";
import { useProjects } from "@/store/projects";
import { flushAll, flushFile, useWorkspace } from "@/store/workspace";
import type { FileItem } from "@/types";
import type { Entries } from "@/types/project";

const STATUS_LABEL = {
    unsaved: "Unsaved",
    saving: "Saving…",
    error: "Save failed",
};

function toEntries(files: FileItem[]): Entries {
    const entries: Entries = {};
    for (const f of files) {
        entries[f.path] = f.isDirectory
            ? { type: "dir" }
            : { type: "file", content: f.content ?? "" };
    }
    return entries;
}

const toggle = (panel: ImperativePanelHandle | null) => {
    if (!panel) return;
    if (panel.isCollapsed()) panel.expand(15);
    else panel.collapse();
};

function Handle({ horizontal }: { horizontal?: boolean }) {
    return (
        <PanelResizeHandle
            className={cn(
                "relative bg-border transition-colors after:absolute after:z-10 data-[resize-handle-state=drag]:bg-primary data-[resize-handle-state=hover]:bg-primary",
                horizontal ? "h-px after:inset-x-0 after:-inset-y-1" : "w-px after:inset-y-0 after:-inset-x-1",
            )}
        />
    );
}

export default function Workbench() {
    const sidebar = useRef<ImperativePanelHandle>(null);
    const terminal = useRef<ImperativePanelHandle>(null);
    const [sidebarOpen, setSidebarOpen] = useState(true);
    const [terminalOpen, setTerminalOpen] = useState(true);
    const [cursor, setCursor] = useState({ line: 1, column: 1 });
    const [loadedId, setLoadedId] = useState<string | null>(null);
    const [loadError, setLoadError] = useState(false);
    const onCursor = useCallback((line: number, column: number) => setCursor({ line, column }), []);

    const { projectId } = useParams<{ projectId: string }>();
    const project = useProjects((state) => state.projects.find((p) => p.id === projectId));

    const activePath = useWorkspace((s) => s.activePath);
    const openProject = useWorkspace((s) => s.openProject);
    const status = useWorkspace((s) => (s.activePath ? s.saveStatus[s.activePath] : undefined));
    const fetchFiles = useFiles((s) => s.fetchFiles);
    const clearFiles = useFiles((s) => s.clearFiles);

    useEffect(() => {
        // Capture phase, so the shortcuts work while the editor or terminal has focus.
        const onKey = (e: KeyboardEvent) => {
            const mod = e.ctrlKey || e.metaKey;
            if (!mod) return;
            if (e.code === "KeyB") toggle(sidebar.current);
            else if (e.code === "Backquote" || e.code === "KeyJ") toggle(terminal.current);
            else if (e.code === "KeyS") {
                const path = useWorkspace.getState().activePath;
                if (path) void flushFile(path);
            } else return;
            e.preventDefault();
            e.stopPropagation();
        };
        window.addEventListener("keydown", onKey, true);
        return () => window.removeEventListener("keydown", onKey, true);
    }, []);

    useEffect(() => {
        if (!projectId) return;
        let cancelled = false;

        const load = async () => {
            setLoadError(false);
            await flushAll(); // save pending edits before fetching
            if (cancelled) return;

            clearFiles();
            await fetchFiles(projectId);
            if (cancelled) return;

            const { files, error } = useFiles.getState();
            if (error) throw new Error(error);

            // Don't wait for the project list; fall back to "js".
            const projectType =
                useProjects.getState().projects.find((p) => p.id === projectId)?.type ?? "js";
            const ok = await openProject(projectId, projectType, toEntries(files));
            if (cancelled) return;
            if (ok) setLoadedId(projectId);
            else setLoadError(true);
        };

        load().catch(() => {
            if (!cancelled) setLoadError(true);
        });

        return () => {
            cancelled = true;
        };
    }, [projectId, fetchFiles, clearFiles, openProject]);

    useEffect(() => {
        const warn = (e: BeforeUnloadEvent) => {
            if (Object.keys(useWorkspace.getState().saveStatus).length === 0) return;
            e.preventDefault();
            void flushAll();
        };
        window.addEventListener("beforeunload", warn);
        return () => {
            window.removeEventListener("beforeunload", warn);
            void flushAll(); // leaving the editor page
        };
    }, []);

    const activity = [
        { label: "Explorer (Ctrl+B)", icon: Files, on: sidebarOpen, run: () => toggle(sidebar.current) },
        { label: "Terminal (Ctrl+`)", icon: SquareTerminal, on: terminalOpen, run: () => toggle(terminal.current) },
    ];

    if (loadError) return <p className="p-4">Could not open the project. Check your connection and reload.</p>;
    if (loadedId !== projectId) return <p className="p-4">Loading project…</p>;

    return (
        <TooltipProvider delayDuration={300}>
            <div className="flex h-dvh flex-col">
                <div className="flex min-h-0 flex-1">
                    <aside className="flex w-12 shrink-0 flex-col items-center gap-2 border-r border-border bg-panel py-2">
                        {activity.map(({ label, icon: Icon, on, run }) => (
                            <Tooltip key={label} label={label} side="right">
                                <Button size="icon" className={cn("size-9", on && "text-foreground")} aria-label={label} aria-pressed={on} onClick={run}>
                                    <Icon className="size-5" strokeWidth={1.6} />
                                </Button>
                            </Tooltip>
                        ))}
                    </aside>

                    <PanelGroup direction="horizontal" autoSaveId="code-editor:columns" className="min-w-0 flex-1">
                        <Panel
                            ref={sidebar}
                            id="sidebar"
                            order={1}
                            defaultSize={20}
                            minSize={12}
                            maxSize={45}
                            collapsible
                            onCollapse={() => setSidebarOpen(false)}
                            onExpand={() => setSidebarOpen(true)}
                        >
                            <Explorer projectName={project?.name ?? "Untitled Project"} />
                        </Panel>
                        <Handle />
                        <Panel id="main" order={2} minSize={30}>
                            <PanelGroup direction="vertical" autoSaveId="code-editor:rows">
                                <Panel id="editor" order={1} minSize={15}>
                                    <EditorArea onCursor={onCursor} />
                                </Panel>
                                <Handle horizontal />
                                <Panel
                                    ref={terminal}
                                    id="terminal"
                                    order={2}
                                    defaultSize={32}
                                    minSize={12}
                                    maxSize={80}
                                    collapsible
                                    onCollapse={() => setTerminalOpen(false)}
                                    onExpand={() => setTerminalOpen(true)}
                                >
                                    {/* Stays mounted while collapsed so history survives hiding it. */}
                                    <section aria-label="Terminal" className={cn("flex h-full flex-col bg-panel", !terminalOpen && "hidden")}>
                                        <header className="flex h-9 shrink-0 items-center justify-between pr-2 pl-4">
                                            <span className="text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">Terminal</span>
                                            <Button size="icon" aria-label="Hide terminal" onClick={() => terminal.current?.collapse()}>
                                                <ChevronDown className="size-4" />
                                            </Button>
                                        </header>
                                        <div className="min-h-0 flex-1 pb-2 pl-4">
                                            <Terminal visible={terminalOpen} />
                                        </div>
                                    </section>
                                </Panel>
                            </PanelGroup>
                        </Panel>
                    </PanelGroup>
                </div>

                <footer className="flex h-7 shrink-0 items-center justify-between border-t border-border bg-panel px-3 text-xs text-muted">
                    <button className="flex cursor-pointer items-center gap-1.5 hover:text-foreground" onClick={() => toggle(terminal.current)}>
                        <PanelBottom className="size-3.5" />
                        {terminalOpen ? "Hide" : "Show"} terminal
                    </button>
                    {activePath && (
                        <div className="flex gap-5">
                            <span>Ln {cursor.line}, Col {cursor.column}</span>
                            <span>UTF-8</span>
                            <span>{status ? STATUS_LABEL[status] : "Saved"}</span>
                            <span>{languageFor(activePath).label}</span>
                        </div>
                    )}
                </footer>
            </div>
        </TooltipProvider>
    );
}