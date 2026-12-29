"use client";

import Editor from "@monaco-editor/react";
import { ChevronRight, X } from "lucide-react";
import { useEffect } from "react";
import { FileIcon } from "@/components/FileIcon";
import { languageFor } from "@/lib/languages";
import { monaco } from "@/lib/monaco";
import { basename } from "@/lib/paths";
import { cn } from "@/lib/utils";
import { has, useWorkspace } from "@/store/workspace";

const modelUri = (path: string) => `file:///${path.split("/").map(encodeURIComponent).join("/")}`;

// Drop editor models for files that were renamed or deleted, so stale text never comes back.
function useModelCleanup() {
    const entries = useWorkspace((s) => s.entries);
    useEffect(() => {
        const alive = new Set(Object.keys(entries).map((p) => monaco.Uri.parse(modelUri(p)).toString()));
        // Deferred so the editor has switched away from a model before it is disposed.
        const timer = setTimeout(() => {
            for (const model of monaco.editor.getModels()) {
                const uri = model.uri.toString();
                if (model.uri.scheme === "file" && !alive.has(uri)) model.dispose();
            }
        });

        return () => clearTimeout(timer);
    }, [entries]);
}

export default function EditorArea({ onCursor }: { onCursor: (line: number, column: number) => void }) {
    const entries = useWorkspace((s) => s.entries);
    const openTabs = useWorkspace((s) => s.openTabs);
    const activePath = useWorkspace((s) => s.activePath);

    const openFile = useWorkspace((s) => s.openFile);
    const closeTab = useWorkspace((s) => s.closeTab);
    const writeFile = useWorkspace((s) => s.writeFile);
    useModelCleanup();

    const entry = activePath && has(entries, activePath) ? entries[activePath] : null;

    return (
        <div className="flex h-full min-w-0 flex-col bg-background">
            {openTabs.length > 0 && (
                <div role="tablist" className="flex h-10 shrink-0 overflow-x-auto border-b border-border bg-panel">
                    {openTabs.map((path) => (
                        <div
                            key={path}
                            className={cn(
                                "group flex shrink-0 items-center border-r border-t-2 border-r-border pr-2 text-[13px]",
                                path === activePath ? "border-t-primary bg-background" : "border-t-transparent text-muted",
                            )}
                            onMouseDown={(e) => {
                                if (e.button === 1) {
                                    e.preventDefault();
                                    closeTab(path);
                                }
                            }}
                        >
                            <button
                                role="tab"
                                aria-selected={path === activePath}
                                title={path}
                                onClick={() => openFile(path)}
                                className="flex h-full cursor-pointer items-center gap-2 pr-2 pl-4"
                            >
                                <FileIcon name={basename(path)} />
                                {basename(path)}
                            </button>
                            <button
                                aria-label={`Close ${basename(path)}`}
                                onClick={() => closeTab(path)}
                                className={cn(
                                    "cursor-pointer rounded p-0.5 text-muted hover:bg-accent hover:text-foreground focus:opacity-100 group-hover:opacity-100",
                                    path !== activePath && "opacity-0",
                                )}
                            >
                                <X className="size-3.5" />
                            </button>
                        </div>
                    ))}
                </div>
            )}

            {activePath && entry?.type === "file" ? (
                <>
                    <nav aria-label="Breadcrumb" className="flex h-8 shrink-0 items-center gap-1 px-5 text-xs text-muted">
                        {activePath.split("/").map((part, i, all) => (
                            <span key={i} className="flex items-center gap-1">
                                {i > 0 && <ChevronRight className="size-3" />}
                                {i === all.length - 1 && <FileIcon name={part} />}
                                {part}
                            </span>
                        ))}
                    </nav>
                    <div className="min-h-0 flex-1">
                        <Editor
                            theme="minimal-dark"
                            path={modelUri(activePath)}
                            language={languageFor(activePath).id}
                            value={entry.content}
                            onChange={(value) => writeFile(activePath, value ?? "")}
                            onMount={(editor) => {
                                const report = () => {
                                    const position = editor.getPosition();
                                    if (position) onCursor(position.lineNumber, position.column);
                                };
                                editor.onDidChangeCursorPosition(report);
                                editor.onDidChangeModel(report);
                                report();
                            }}
                            options={{
                                automaticLayout: true,
                                lineNumbers: "on",
                                fontSize: 14,
                                lineHeight: 22,
                                fontFamily: 'ui-monospace, "JetBrains Mono", Menlo, Consolas, monospace',
                                minimap: { enabled: true, renderCharacters: false },
                                padding: { top: 8, bottom: 16 },
                                scrollBeyondLastLine: false,
                                smoothScrolling: true,
                                bracketPairColorization: { enabled: true },
                                fixedOverflowWidgets: true,
                            }}
                        />
                    </div>
                </>
            ) : (
                <div className="flex flex-1 flex-col items-center justify-center gap-4 p-8 text-center text-sm text-muted-foreground">
                    <p className="text-base text-foreground">No file open</p>
                    <p>Pick a file in the explorer.</p>
                    <p className="text-xs">Ctrl/⌘ + B toggles the sidebar · Ctrl + ` toggles the terminal</p>
                </div>
            )}
        </div>
    );
}
