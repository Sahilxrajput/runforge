"use client";

import { Loader2 } from "lucide-react";
import { useParams, useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import {
    Panel,
    PanelGroup,
    type ImperativePanelHandle,
} from "react-resizable-panels";

import "@/lib/monaco";

import ActivityBar from "@/features/editor/components/ActivityBar";
import EditorArea from "@/features/editor/components/EditorArea";
import WorkbenchHeader from "@/features/editor/components/WorkbenchHeader";
import WorkbenchBottomPanel from "@/features/editor/components/WorkbenchBottomPanel";
import WorkbenchStatusBar from "@/features/editor/components/WorkbenchStatusBar";
import WorkbenchResizeHandle from "@/features/editor/components/WorkbenchResizeHandle";

import { useWorkbenchProject } from "@/features/editor/hooks/useWorkbenchProject";
import { useWorkbenchShortcuts } from "@/features/editor/hooks/useWorkbenchShortcuts";

import Explorer from "@/features/explorer/components/Explorer";

import { TooltipProvider } from "@/components/ui/tooltip";

import ExecutionProvider from "@/features/execution/providers/ExecutionProvider";
import WorkspaceSocketProvider from "@/providers/WorkspaceSocketProvider";

import { flushAll, useWorkspace } from "@/stores/workspace";
import { useWorkspaceRuntime } from "@/stores/workspace-runtime";

function toggle(panel: ImperativePanelHandle | null) {
    if (!panel) return;

    if (panel.isCollapsed()) {
        panel.expand(15);
    } else {
        panel.collapse();
    }
}

function WorkbenchContent() {
    const sidebar = useRef<ImperativePanelHandle>(null);
    const terminal = useRef<ImperativePanelHandle>(null);

    const [sidebarOpen, setSidebarOpen] = useState(true);
    const [terminalOpen, setTerminalOpen] = useState(true);

    const [bottomTab, setBottomTab] = useState<"terminal" | "output">(
        "terminal"
    );

    const [cursor, setCursor] = useState({
        line: 1,
        column: 1,
    });

    const { projectId } = useParams<{ projectId: string }>();
    const router = useRouter();

    // Project loading and workspace initialization.
    const {
        project,
        loadedId,
        loadError,
    } = useWorkbenchProject(projectId);

    // Editor state.
    const activePath = useWorkspace((state) => state.activePath);

    const saveStatus = useWorkspace((state) =>
        state.activePath
            ? state.saveStatus[state.activePath]
            : undefined
    );

    // Workspace runtime state.
    const workspace = useWorkspaceRuntime(
        (state) => state.workspace
    );

    const workspaceStatus = useWorkspaceRuntime(
        (state) => state.status
    );

    const workspaceError = useWorkspaceRuntime(
        (state) => state.error
    );

    const workspaceInitializing = useWorkspaceRuntime(
        (state) => state.initializing
    );

    const runtimeProjectId = useWorkspaceRuntime(
        (state) => state.projectId
    );

    const initializeWorkspace = useWorkspaceRuntime(
        (state) => state.initialize
    );

    // Only use runtime state belonging to the current project.
    const isCurrentRuntime = runtimeProjectId === projectId;

    const currentWorkspace =
        isCurrentRuntime && workspace?.projectId === projectId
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

    // Terminal receives an ID only after successful startup.
    const terminalWorkspaceId =
        currentWorkspace && currentWorkspaceStatus === "RUNNING"
            ? currentWorkspace.id
            : null;

    // Editor cursor position.
    const onCursor = useCallback(
        (line: number, column: number) => {
            setCursor({ line, column });
        },
        []
    );

    // Keyboard shortcuts.
    useWorkbenchShortcuts({
        sidebar,
        terminal,
    });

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

    // Retry workspace initialization.
    const retryWorkspace = useCallback(() => {
        if (!projectId) return;

        void initializeWorkspace(projectId);
    }, [projectId, initializeWorkspace]);

    // Return to projects.
    const handleGoBack = async () => {
        await flushAll();
        router.push("/");
    };

    // Project loading error.
    if (loadError) {
        return (
            <div className="flex h-dvh items-center justify-center p-4">
                <div className="space-y-3 text-center">
                    <p className="text-sm text-destructive">
                        Could not open the project.
                    </p>

                    <button
                        type="button"
                        className="rounded-md border px-4 py-2 text-sm"
                        onClick={() => window.location.reload()}
                    >
                        Reload project
                    </button>
                </div>
            </div>
        );
    }

    // Project loading state.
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
                {/* Workspace header */}
                {(currentWorkspaceInitializing ||
                    currentWorkspaceError ||
                    currentWorkspaceStatus === "RUNNING") && (
                        <WorkbenchHeader
                            projectName={project?.name ?? "Loading project..."}
                            initializing={currentWorkspaceInitializing}
                            workspaceStatus={currentWorkspaceStatus}
                            workspaceError={currentWorkspaceError}
                            onGoBack={handleGoBack}
                            onRetry={retryWorkspace}
                            onRun={() => setBottomTab("output")}
                            canRun={Boolean(terminalWorkspaceId)}
                        />
                    )}

                <div className="flex min-h-0 flex-1">
                    {/* Activity bar */}
                    <ActivityBar
                        sidebarOpen={sidebarOpen}
                        terminalOpen={terminalOpen}
                        onToggleSidebar={() => toggle(sidebar.current)}
                        onToggleTerminal={() => toggle(terminal.current)}
                    />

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

                        <WorkbenchResizeHandle />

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

                                <WorkbenchResizeHandle horizontal />

                                {/* Terminal and output */}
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
                                    <WorkbenchBottomPanel
                                        activeTab={bottomTab}
                                        onTabChange={setBottomTab}
                                        terminalOpen={terminalOpen}
                                        workspaceId={terminalWorkspaceId}
                                        onHide={() => terminal.current?.collapse()}
                                    />
                                </Panel>
                            </PanelGroup>
                        </Panel>
                    </PanelGroup>
                </div>

                {/* Status bar */}
                <WorkbenchStatusBar
                    activePath={activePath}
                    cursor={cursor}
                    saveStatus={saveStatus}
                    workspaceStatus={currentWorkspaceStatus}
                    terminalOpen={terminalOpen}
                    onToggleTerminal={() => toggle(terminal.current)}
                />
            </div>
        </TooltipProvider>
    );
}

export default function Workbench() {
    const { projectId } = useParams<{ projectId: string }>();

    const workspace = useWorkspaceRuntime(
        (state) => state.workspace
    );

    const status = useWorkspaceRuntime(
        (state) => state.status
    );

    const runtimeProjectId = useWorkspaceRuntime(
        (state) => state.projectId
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