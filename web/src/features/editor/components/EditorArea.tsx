
"use client";

import Editor from "@monaco-editor/react";
import { ChevronRight, X } from "lucide-react";
import { useEffect } from "react";

import { FileIcon } from "@/features/explorer/components/FileIcon";
import { languageFor } from "@/lib/languages";
import { monaco } from "@/lib/monaco";
import { basename } from "@/lib/paths";
import { cn } from "@/lib/utils";
import { has, useWorkspace } from "@/stores/workspace";

const modelUri = (path: string) =>
    `file:///${path.split("/").map(encodeURIComponent).join("/")}`;

// Dispose models belonging to files that were renamed or deleted.
function useModelCleanup() {
    const entries = useWorkspace((state) => state.entries);

    useEffect(() => {
        const alive = new Set(
            Object.keys(entries).map((path) =>
                monaco.Uri.parse(modelUri(path)).toString()
            )
        );

        const timer = setTimeout(() => {
            for (const model of monaco.editor.getModels()) {
                const uri = model.uri.toString();

                if (model.uri.scheme === "file" && !alive.has(uri)) {
                    model.dispose();
                }
            }
        });

        return () => clearTimeout(timer);
    }, [entries]);
}

interface EditorAreaProps {
    onCursor: (line: number, column: number) => void;
}

export default function EditorArea({ onCursor }: EditorAreaProps) {
    const entries = useWorkspace((state) => state.entries);
    const openTabs = useWorkspace((state) => state.openTabs);
    const activePath = useWorkspace((state) => state.activePath);

    const openFile = useWorkspace((state) => state.openFile);
    const closeTab = useWorkspace((state) => state.closeTab);
    const writeFile = useWorkspace((state) => state.writeFile);

    useModelCleanup();

    const entry =
        activePath && has(entries, activePath)
            ? entries[activePath]
            : null;

    return (
        <div className="flex h-full min-w-0 flex-col bg-background">
            {/* Editor tabs */}
            {openTabs.length > 0 && (
                <div
                    role="tablist"
                    className="flex h-10 shrink-0 overflow-x-auto border-b border-border bg-panel"
                >
                    {openTabs.map((path) => (
                        <div
                            key={path}
                            className={cn(
                                "group flex shrink-0 items-center border-r border-t-2 border-r-border pr-2 text-[13px]",
                                path === activePath
                                    ? "border-t-primary bg-background"
                                    : "border-t-transparent text-muted"
                            )}
                            onMouseDown={(event) => {
                                if (event.button === 1) {
                                    event.preventDefault();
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
                                    path !== activePath && "opacity-0"
                                )}
                            >
                                <X className="size-3.5" />
                            </button>
                        </div>
                    ))}
                </div>
            )}

            {/* Active editor */}
            {activePath && entry?.type === "file" ? (
                <>
                    <nav
                        aria-label="Breadcrumb"
                        className="flex h-8 shrink-0 items-center gap-1 px-5 text-xs text-muted"
                    >
                        {activePath.split("/").map((part, index, all) => (
                            <span
                                key={`${index}-${part}`}
                                className="flex items-center gap-1"
                            >
                                {index > 0 && <ChevronRight className="size-3" />}

                                {index === all.length - 1 && (
                                    <FileIcon name={part} />
                                )}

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
                            onChange={(value) =>
                                writeFile(activePath, value ?? "")
                            }
                            onMount={(editor) => {
                                const report = () => {
                                    const position = editor.getPosition();

                                    if (position) {
                                        onCursor(
                                            position.lineNumber,
                                            position.column
                                        );
                                    }
                                };

                                const cursorListener =
                                    editor.onDidChangeCursorPosition(report);

                                const modelListener =
                                    editor.onDidChangeModel(report);

                                report();

                                // Prevent accumulating Monaco listeners.
                                editor.onDidDispose(() => {
                                    cursorListener.dispose();
                                    modelListener.dispose();
                                });
                            }}
                            options={{
                                automaticLayout: true,
                                lineNumbers: "on",
                                fontSize: 14,
                                lineHeight: 22,
                                fontFamily:
                                    'ui-monospace, "JetBrains Mono", Menlo, Consolas, monospace',
                                minimap: {
                                    enabled: true,
                                    renderCharacters: false,
                                },
                                padding: {
                                    top: 8,
                                    bottom: 16,
                                },
                                scrollBeyondLastLine: false,
                                smoothScrolling: true,
                                bracketPairColorization: {
                                    enabled: true,
                                },
                                fixedOverflowWidgets: true,
                            }}
                        />
                    </div>
                </>
            ) : (
                <div className="flex flex-1 flex-col items-center justify-center gap-4 p-8 text-center text-sm text-muted-foreground">
                    <p className="text-base text-foreground">
                        No file open
                    </p>

                    <p>Pick a file in the explorer.</p>

                    <p className="text-xs">
                        Ctrl/⌘ + B toggles the sidebar · Ctrl + ` toggles the terminal
                    </p>
                </div>
            )}
        </div>
    );
}
