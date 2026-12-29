"use client";

import {
    Home,
    ChevronDown,
    Files,
    Loader2,
    PanelBottom,
    SquareTerminal,
} from "lucide-react";
import { useParams, useRouter } from "next/navigation";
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
import ExecutionOutput from "@/components/ExecutionOutput";
import ExecutionProvider from "@/providers/ExecutionProvider";
import { Tooltip, TooltipProvider } from "@/components/ui/tooltip";

import { languageFor } from "@/lib/languages";
import { cn } from "@/lib/utils";

import { useFiles } from "@/store/files";
import { useProjects } from "@/store/projects";
import {
    flushAll,
    flushFile,
    useWorkspace,
} from "@/store/workspace";
import { useWorkspaceRuntime } from "@/store/workspace-runtime";
import RunControls from "@/components/RunControls";

import type { FileItem } from "@/types";
import type { Entries } from "@/types/project";

const STATUS_LABEL = {
    unsaved: "Unsaved",
    saving: "Saving…",
    error: "Save failed",
};

function toEntries(files: FileItem[]): Entries {
    const entries: Entries = {};

    for (const file of files) {
        entries[file.path] = file.isDirectory
            ? { type: "dir" }
            : {
                type: "file",
                content: file.content ?? "",
            };
    }

    return entries;
}

const toggle = (panel: ImperativePanelHandle | null) => {
    if (!panel) return;

    if (panel.isCollapsed()) {
        panel.expand(15);
    } else {
        panel.collapse();
    }
};

function Handle({ horizontal }: { horizontal?: boolean }) {
    return (
        <PanelResizeHandle
            className={cn(
                "relative bg-border transition-colors after:absolute after:z-10 data-[resize-handle-state=drag]:bg-primary data-[resize-handle-state=hover]:bg-primary",
                horizontal
                    ? "h-px after:inset-x-0 after:-inset-y-1"
                    : "w-px after:inset-y-0 after:-inset-x-1",
            )}
        />
    );
}

function WorkbenchContent() {
    const sidebar = useRef<ImperativePanelHandle>(null);
    const terminal = useRef<ImperativePanelHandle>(null);

    const [sidebarOpen, setSidebarOpen] = useState(true);
    const [terminalOpen, setTerminalOpen] = useState(true);
    const [bottomTab, setBottomTab] = useState<"terminal" | "output">(
        "terminal",
    );

    const [cursor, setCursor] = useState({
        line: 1,
        column: 1,
    });

    const [loadedId, setLoadedId] = useState<string | null>(null);
    const [loadError, setLoadError] = useState(false);

    const { projectId } = useParams<{ projectId: string }>();
    const router = useRouter();

    // Project metadata
    const project = useProjects((state) =>
        state.projects.find((item) => item.id === projectId),
    );

    const fetchProjectById = useProjects(
        (state) => state.fetchProjectById,
    );


    // Editor state
    const activePath = useWorkspace((state) => state.activePath);

    const openProject = useWorkspace((state) => state.openProject);

    const saveStatus = useWorkspace((state) =>
        state.activePath
            ? state.saveStatus[state.activePath]
            : undefined,
    );

    // File state
    const fetchFiles = useFiles((state) => state.fetchFiles);
    const clearFiles = useFiles((state) => state.clearFiles);

    // Workspace runtime state
    const initializeWorkspace = useWorkspaceRuntime(
        (state) => state.initialize,
    );

    const workspace = useWorkspaceRuntime(
        (state) => state.workspace,
    );

    const workspaceStatus = useWorkspaceRuntime(
        (state) => state.status,
    );

    const workspaceError = useWorkspaceRuntime(
        (state) => state.error,
    );

    const workspaceInitializing = useWorkspaceRuntime(
        (state) => state.initializing,
    );

    const runtimeProjectId = useWorkspaceRuntime(
        (state) => state.projectId,
    );

    // Only use runtime state belonging to the currently open project.
    const isCurrentRuntime = runtimeProjectId === projectId;

    const currentWorkspace =
        isCurrentRuntime &&
            workspace?.projectId === projectId
            ? workspace
            : null;

    const currentWorkspaceStatus = isCurrentRuntime
        ? workspaceStatus
        : null;

    const currentWorkspaceError = isCurrentRuntime
        ? workspaceError
        : null;

    const currentWorkspaceInitializing =
        isCurrentRuntime && workspaceInitializing;

    // The terminal only receives an ID after successful startup.
    const terminalWorkspaceId =
        currentWorkspace &&
            currentWorkspaceStatus === "RUNNING"
            ? currentWorkspace.id
            : null;

    const onCursor = useCallback(
        (line: number, column: number) => {
            setCursor({ line, column });
        },
        [],
    );

    // Initialize or retrieve the Docker workspace.
    useEffect(() => {
        if (!projectId) return;

        void initializeWorkspace(projectId);
    }, [projectId, initializeWorkspace]);

    // Keyboard shortcuts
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
    }, []);

    // Load project files into the editor.
    useEffect(() => {
        if (!projectId) return;

        let cancelled = false;

        const load = async () => {
            setLoadedId(null);
            setLoadError(false);

            // Save pending changes before switching projects.
            await flushAll();

            if (cancelled) return;

            clearFiles();

            await fetchFiles(projectId);

            if (cancelled) return;

            const { files, error } = useFiles.getState();

            if (error) {
                throw new Error(error);
            }

            const entries = toEntries(files);

            const ok = await openProject(
                projectId,
                project?.template ?? "javascript",
                entries,
            );

            if (cancelled) return;

            if (ok) {
                setLoadedId(projectId);
            } else {
                setLoadError(true);
            }
        };

        load().catch(() => {
            if (!cancelled) {
                setLoadError(true);
            }
        });

        return () => {
            cancelled = true;
        };
    }, [
        projectId,
        project?.template,
        fetchFiles,
        clearFiles,
        openProject,
    ]);

    useEffect(() => {
        if (!projectId || project) return;

        void fetchProjectById(projectId);
    }, [projectId, project, fetchProjectById]);

    // Save pending changes when leaving the editor.
    useEffect(() => {
        const warn = (event: BeforeUnloadEvent) => {
            const saveStatuses = useWorkspace.getState().saveStatus;

            if (Object.keys(saveStatuses).length === 0) return;

            event.preventDefault();
            void flushAll();
        };

        window.addEventListener("beforeunload", warn);

        return () => {
            window.removeEventListener("beforeunload", warn);
            void flushAll();
        };
    }, []);

    const retryWorkspace = useCallback(() => {
        if (!projectId) return;

        void initializeWorkspace(projectId);
    }, [projectId, initializeWorkspace]);

    const activity = [
        {
            label: "Explorer (Ctrl+B)",
            icon: Files,
            on: sidebarOpen,
            run: () => toggle(sidebar.current),
        },
        {
            label: "Terminal (Ctrl+`)",
            icon: SquareTerminal,
            on: terminalOpen,
            run: () => toggle(terminal.current),
        },
    ];

    const handleGoBack = async () => {
        await flushAll();
        router.push("/");
    };

    if (loadError) {
        return (
            <div className="flex h-dvh items-center justify-center p-4">
                <div className="space-y-3 text-center">
                    <p className="text-sm text-destructive">
                        Could not open the project.
                    </p>

                    <Button
                        variant="outline"
                        onClick={() => window.location.reload()}
                    >
                        Reload project
                    </Button>
                </div>
            </div>
        );
    }

    if (loadedId !== projectId) {
        return (
            <div className="flex h-dvh items-center justify-center gap-2 text-sm text-muted-foreground">
                <Loader2 className="size-4 animate-spin" />
                Loading project…
            </div>
        );
    }

    return (
        <TooltipProvider delayDuration={300}>
            <div className="flex h-dvh flex-col">
                {/* Workspace status */}
                {(currentWorkspaceInitializing ||
                    currentWorkspaceError ||
                    currentWorkspaceStatus === "RUNNING") && (
                        <div
                            className={cn(
                                "flex min-h-9 shrink-0 items-center justify-between border-b pl-2 pr-4 py-1.5 text-xs",
                                currentWorkspaceError
                                    ? "border-destructive/30 bg-destructive/5 text-destructive"
                                    : "border-border bg-panel text-muted-foreground",
                            )}
                        >
                            <div className="flex items-center gap-3">
                                <Button
                                    variant="destructive"
                                    size="icon-lg"
                                    className="size-7"
                                    onClick={handleGoBack}
                                    aria-label="Back to projects"
                                    title="Back to projects"
                                >
                                    <Home className="size-4" />
                                </Button>

                                <div className="h-4 w-px bg-border" />

                                {currentWorkspaceInitializing && (
                                    <>
                                        <Loader2 className="size-3.5 animate-spin" />
                                        <span>
                                            Starting workspace. Waiting for
                                            container and Agent…
                                        </span>
                                    </>
                                )}

                                {!currentWorkspaceInitializing &&
                                    currentWorkspaceError && (
                                        <span>
                                            Workspace failed:{" "}
                                            {currentWorkspaceError}
                                        </span>
                                    )}

                                {!currentWorkspaceInitializing &&
                                    !currentWorkspaceError &&
                                    currentWorkspaceStatus === "RUNNING" && (
                                        <>
                                            <span className="size-2 rounded-full bg-green-500" />
                                            <span>Workspace running</span>
                                        </>
                                    )}
                            </div>

                            <div className="flex items-center gap-2">
                                {currentWorkspaceError && (
                                    <Button
                                        variant="ghost"
                                        size="sm"
                                        className="h-7"
                                        onClick={retryWorkspace}
                                    >
                                        Retry
                                    </Button>
                                )}

                                {terminalWorkspaceId && (
                                    <RunControls onRun={() => setBottomTab("output")} />
                                )}
                            </div>
                        </div>
                    )}

                <div className="flex min-h-0 flex-1">
                    {/* Activity bar */}
                    <aside className="flex w-12 shrink-0 flex-col items-center gap-2 border-r border-border bg-panel py-2">
                        {activity.map(
                            ({ label, icon: Icon, on, run }) => (
                                <Tooltip
                                    key={label}
                                    label={label}
                                    side="right"
                                >
                                    <Button
                                        size="icon"
                                        className={cn(
                                            "size-9",
                                            on && "text-foreground",
                                        )}
                                        aria-label={label}
                                        aria-pressed={on}
                                        onClick={run}
                                    >
                                        <Icon
                                            className="size-5"
                                            strokeWidth={1.6}
                                        />
                                    </Button>
                                </Tooltip>
                            ),
                        )}
                    </aside>

                    {/* Main panels */}
                    <PanelGroup
                        direction="horizontal"
                        autoSaveId="code-editor:columns"
                        className="min-w-0 flex-1"
                    >
                        {/* Explorer */}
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
                            <Explorer
                                projectName={project?.name ?? "Loading project..."}
                            />
                        </Panel>

                        <Handle />

                        {/* Editor and terminal */}
                        <Panel
                            id="main"
                            order={2}
                            minSize={30}
                        >
                            <PanelGroup
                                direction="vertical"
                                autoSaveId="code-editor:rows"
                            >
                                {/* Editor */}
                                <Panel
                                    id="editor"
                                    order={1}
                                    minSize={15}
                                >
                                    <EditorArea onCursor={onCursor} />
                                </Panel>

                                <Handle horizontal />

                                {/* Terminal */}
                                <Panel
                                    ref={terminal}
                                    id="terminal"
                                    order={2}
                                    defaultSize={32}
                                    minSize={12}
                                    maxSize={80}
                                    collapsible
                                    onCollapse={() =>
                                        setTerminalOpen(false)
                                    }
                                    onExpand={() =>
                                        setTerminalOpen(true)
                                    }
                                >
                                    <section className="flex h-full flex-col bg-panel">
                                        <header className="flex h-9 shrink-0 items-center justify-between border-b border-border pr-2 pl-4">
                                            <div className="flex h-full items-center gap-4">
                                                <button
                                                    onClick={() => setBottomTab("terminal")}
                                                    className={cn(
                                                        "relative flex h-full items-center gap-2 text-[11px] font-semibold tracking-wider uppercase",
                                                        bottomTab === "terminal"
                                                            ? "text-foreground"
                                                            : "text-muted-foreground hover:text-foreground",
                                                    )}
                                                >
                                                    Terminal

                                                    {currentWorkspaceStatus === "RUNNING" && (
                                                        <span className="size-1.5 rounded-full bg-green-500" />
                                                    )}

                                                    {bottomTab === "terminal" && (
                                                        <span className="absolute inset-x-0 bottom-0 h-0.5 bg-primary" />
                                                    )}
                                                </button>

                                                <button
                                                    onClick={() => setBottomTab("output")}
                                                    className={cn(
                                                        "relative flex h-full items-center text-[11px] font-semibold tracking-wider uppercase",
                                                        bottomTab === "output"
                                                            ? "text-foreground"
                                                            : "text-muted-foreground hover:text-foreground",
                                                    )}
                                                >
                                                    Output

                                                    {bottomTab === "output" && (
                                                        <span className="absolute inset-x-0 bottom-0 h-0.5 bg-primary" />
                                                    )}
                                                </button>
                                            </div>

                                            <Button
                                                size="icon"
                                                variant="ghost"
                                                aria-label="Hide bottom panel"
                                                onClick={() => terminal.current?.collapse()}
                                            >
                                                <ChevronDown className="size-4" />
                                            </Button>
                                        </header>

                                        {/* Keep Terminal mounted when switching tabs.
        Otherwise switching to Output would stop its PTY. */}
                                        <div
                                            className={cn(
                                                "min-h-0 flex-1 pb-2 pl-4",
                                                bottomTab !== "terminal" && "hidden",
                                            )}
                                        >
                                            <Terminal
                                                visible={terminalOpen && bottomTab === "terminal"}
                                                workspaceId={terminalWorkspaceId}
                                            />
                                        </div>

                                        {/* Execution output */}
                                        <div
                                            className={cn(
                                                "min-h-0 flex-1",
                                                bottomTab !== "output" && "hidden",
                                            )}
                                        >
                                            {terminalWorkspaceId ? (
                                                <ExecutionOutput />
                                            ) : (
                                                <div className="flex h-full items-center justify-center text-xs text-muted-foreground">
                                                    Start your workspace to run files.
                                                </div>
                                            )}
                                        </div>
                                    </section>
                                </Panel>
                            </PanelGroup>
                        </Panel>
                    </PanelGroup>
                </div>

                {/* Status bar */}
                <footer className="flex h-7 shrink-0 items-center justify-between border-t border-border bg-panel px-3 text-xs text-muted">
                    <button
                        className="flex cursor-pointer items-center gap-1.5 hover:text-foreground"
                        onClick={() => toggle(terminal.current)}
                    >
                        <PanelBottom className="size-3.5" />

                        {terminalOpen ? "Hide" : "Show"} terminal
                    </button>

                    <div className="flex items-center gap-5">
                        {currentWorkspaceStatus && (
                            <span>
                                {currentWorkspaceStatus}
                            </span>
                        )}

                        {activePath && (
                            <>
                                <span>
                                    Ln {cursor.line}, Col {cursor.column}
                                </span>

                                <span>UTF-8</span>

                                <span>
                                    {saveStatus
                                        ? STATUS_LABEL[saveStatus]
                                        : "Saved"}
                                </span>

                                <span>
                                    {languageFor(activePath).label}
                                </span>
                            </>
                        )}
                    </div>
                </footer>
            </div>
        </TooltipProvider>
    );
}


import WorkspaceSocketProvider from "@/providers/WorkspaceSocketProvider";
// import ExecutionProvider from "@/providers/ExecutionProvider";


export default function Workbench() {
    const { projectId } = useParams<{ projectId: string }>();

    const workspace = useWorkspaceRuntime(
        (state) => state.workspace,
    );

    const status = useWorkspaceRuntime(
        (state) => state.status,
    );

    const runtimeProjectId = useWorkspaceRuntime(
        (state) => state.projectId,
    );

    const workspaceId =
        runtimeProjectId === projectId &&
            workspace?.projectId === projectId &&
            status === "RUNNING"
            ? workspace.id
            : null;

    return (
        <WorkspaceSocketProvider
            key={workspaceId ?? "no-workspace"}
            workspaceId={workspaceId}
        >
            <ExecutionProvider workspaceId={workspaceId}>
                <WorkbenchContent />
            </ExecutionProvider>
        </WorkspaceSocketProvider>
    );
}
