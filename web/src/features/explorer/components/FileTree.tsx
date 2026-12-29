"use client";

import { ChevronRight } from "lucide-react";
import type { DragEvent, ReactNode } from "react";

import {
    ContextMenu,
    ContextMenuContent,
    ContextMenuItem,
    ContextMenuSeparator,
    ContextMenuTrigger,
} from "@/components/ui/context-menu";

import { basename, dirname } from "@/lib/paths";
import { cn } from "@/lib/utils";

import { useWorkspace } from "@/stores/workspace";

import type { Entry, FileItem } from "@/types";

import ExplorerNameInput from "./ExplorerNameInput";
import { FileIcon } from "./FileIcon";

import {
    DRAG_TYPE,
    indent,
    type Editing,
} from "../types/explorer.types";

interface FileTreeProps {
    files: FileItem[];
    selected: string;
    editing: Editing | null;
    newFileName: string;
    dropTarget: string | null;

    onSelect: (path: string) => void;
    onSetEditing: (editing: Editing | null) => void;
    onSetNewFileName: (name: string) => void;
    onSetDeleting: (path: string | null) => void;
    onSetDropTarget: (path: string | null) => void;

    onCreate: (
        parent: string,
        type: Entry["type"],
        name: string
    ) => Promise<string | null>;

    onMove: (
        from: string,
        to: string
    ) => Promise<string | null>;

    onStartCreate: (
        target: string,
        type: Entry["type"]
    ) => void;
}

export default function FileTree({
    files,
    selected,
    editing,
    newFileName,
    dropTarget,
    onSelect,
    onSetEditing,
    onSetNewFileName,
    onSetDeleting,
    onSetDropTarget,
    onCreate,
    onMove,
    onStartCreate,
}: FileTreeProps) {
    const expanded = useWorkspace((state) => state.expanded);
    const activePath = useWorkspace((state) => state.activePath);

    const {
        openFile,
        toggleDir,
        expand,
    } = useWorkspace.getState();

    const findFile = (path: string) =>
        files.find((file) => file.path === path);

    const isDirectory = (path: string) =>
        !path || Boolean(findFile(path)?.isDirectory);

    const getChildren = (dir: string) =>
        files
            .filter((file) => dirname(file.path) === dir)
            .sort((a, b) => {
                if (a.isDirectory !== b.isDirectory) {
                    return a.isDirectory ? -1 : 1;
                }

                return a.name.localeCompare(b.name);
            });

    const dropHandlers = (dir: string) => ({
        onDragOver: (e: DragEvent<HTMLDivElement>) => {
            if (!e.dataTransfer.types.includes(DRAG_TYPE)) return;

            e.preventDefault();
            e.stopPropagation();
            onSetDropTarget(dir);
        },

        onDrop: (e: DragEvent<HTMLDivElement>) => {
            e.preventDefault();
            e.stopPropagation();

            onSetDropTarget(null);

            const from = e.dataTransfer.getData(DRAG_TYPE);

            if (!from) return;

            const to = `${dir ? `${dir}/` : ""}${basename(from)}`;

            if (dirname(from) !== dir) {
                void onMove(from, to).then((problem) => {
                    if (problem) {
                        console.error(problem);
                    } else {
                        expand(dir);
                    }
                });
            }
        },
    });

    const createRow = (
        parent: string,
        depth: number
    ): ReactNode =>
        editing?.mode === "create" &&
        editing.parent === parent && (
            <div
                className="flex h-7 items-center gap-1.5 pr-2"
                style={indent(depth)}
            >
                <span className="w-3.5 shrink-0" />

                <FileIcon
                    name={newFileName}
                    dir={editing.type === "dir"}
                />

                <ExplorerNameInput
                    initial=""
                    onChange={onSetNewFileName}
                    onCancel={() => {
                        onSetEditing(null);
                        onSetNewFileName("");
                    }}
                    onSubmit={(name) =>
                        onCreate(editing.parent, editing.type, name)
                    }
                />
            </div>
        );

    const menu = (path: string) => (
        <ContextMenuContent>
            <ContextMenuItem
                onSelect={() => onStartCreate(path, "file")}
            >
                New File
            </ContextMenuItem>

            <ContextMenuItem
                onSelect={() => onStartCreate(path, "dir")}
            >
                New Folder
            </ContextMenuItem>

            {path && (
                <>
                    <ContextMenuSeparator />

                    <ContextMenuItem
                        onSelect={() =>
                            onSetEditing({ mode: "rename", path })
                        }
                    >
                        Rename <kbd className="text-xs text-muted">F2</kbd>
                    </ContextMenuItem>

                    <ContextMenuItem
                        className="text-destructive"
                        onSelect={() => onSetDeleting(path)}
                    >
                        Delete <kbd className="text-xs text-muted">Del</kbd>
                    </ContextMenuItem>
                </>
            )}
        </ContextMenuContent>
    );

    const renderDir = (
        dir: string,
        depth: number
    ): ReactNode => (
        <>
            {createRow(dir, depth)}

            {getChildren(dir).map((file) => {
                const path = file.path;
                const folder = file.isDirectory;
                const open = expanded.includes(path);
                const name = basename(path);

                const renaming =
                    editing?.mode === "rename" &&
                    editing.path === path;

                return (
                    <div key={file.id}>
                        <ContextMenu>
                            <ContextMenuTrigger
                                asChild
                                onContextMenu={(e) => e.stopPropagation()}
                            >
                                <div
                                    role="treeitem"
                                    tabIndex={0}
                                    aria-expanded={folder ? open : undefined}
                                    aria-selected={selected === path}
                                    draggable={!renaming}
                                    onDragStart={(e) =>
                                        e.dataTransfer.setData(DRAG_TYPE, path)
                                    }
                                    onDragEnd={() => onSetDropTarget(null)}
                                    {...dropHandlers(
                                        folder ? path : dirname(path)
                                    )}
                                    onContextMenu={() => onSelect(path)}
                                    onClick={(e) => {
                                        e.stopPropagation();
                                        onSelect(path);

                                        if (folder) {
                                            toggleDir(path);
                                        } else {
                                            openFile(path);
                                        }
                                    }}
                                    onKeyDown={(e) => {
                                        if (renaming) return;

                                        if (e.key === "F2") {
                                            onSetEditing({
                                                mode: "rename",
                                                path,
                                            });
                                        } else if (
                                            e.key === "Delete" ||
                                            (e.metaKey && e.key === "Backspace")
                                        ) {
                                            onSetDeleting(path);
                                        } else if (
                                            e.key === "Enter" ||
                                            e.key === " "
                                        ) {
                                            e.currentTarget.click();
                                        } else {
                                            return;
                                        }

                                        e.preventDefault();
                                    }}
                                    style={indent(depth)}
                                    className={cn(
                                        "flex h-7 cursor-pointer items-center gap-1.5 pr-2 text-[13px] outline-none select-none hover:bg-accent/60 focus-visible:ring-1 focus-visible:ring-primary/60 focus-visible:ring-inset",
                                        (activePath === path ||
                                            selected === path) &&
                                        "bg-accent",
                                        dropTarget === path && "bg-primary/20"
                                    )}
                                >
                                    <ChevronRight
                                        className={cn(
                                            "size-3.5 shrink-0 text-muted transition-transform",
                                            open && "rotate-90",
                                            !folder && "invisible"
                                        )}
                                    />

                                    <FileIcon
                                        name={name}
                                        dir={folder}
                                        open={open}
                                    />

                                    {renaming ? (
                                        <ExplorerNameInput
                                            initial={name}
                                            onCancel={() =>
                                                onSetEditing(null)
                                            }
                                            onSubmit={async (next) => {
                                                const parent = dirname(path);
                                                const to = parent
                                                    ? `${parent}/${next}`
                                                    : next;

                                                return onMove(path, to);
                                            }}
                                        />
                                    ) : (
                                        <span className="truncate">
                                            {name}
                                        </span>
                                    )}
                                </div>
                            </ContextMenuTrigger>

                            {menu(path)}
                        </ContextMenu>

                        {folder && open && renderDir(path, depth + 1)}
                    </div>
                );
            })}
        </>
    );

    return (
        <div
            role="tree"
            aria-label="Files"
            className={cn(
                "min-h-0 flex-1 overflow-auto pb-8",
                dropTarget === "" && "bg-primary/10"
            )}
            onClick={() => onSelect("")}
            onContextMenu={() => onSelect("")}
            {...dropHandlers("")}
        >
            {renderDir("", 0)}
        </div>
    );
}
