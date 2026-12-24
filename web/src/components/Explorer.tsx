"use client";

import { ChevronRight, CopyMinus, FilePlus, FolderPlus } from "lucide-react";
import {
    useEffect,
    useRef,
    useState,
    type DragEvent,
    type ReactNode,
} from "react";

import { ConfirmDialog } from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import {
    ContextMenu,
    ContextMenuContent,
    ContextMenuItem,
    ContextMenuSeparator,
    ContextMenuTrigger,
} from "@/components/ui/context-menu";
import { Tooltip } from "@/components/ui/tooltip";

import { basename, dirname } from "@/lib/paths";
import { cn } from "@/lib/utils";

import { useWorkspace, type Entry } from "@/store/workspace";
import { useFiles } from "@/store/files";
import { useParams } from "next/navigation";
import { getLanguageFromFileName } from "@/lib/file-language";
import { FileIcon } from "./FileIcon";

type Editing =
    | { mode: "create"; parent: string; type: Entry["type"] }
    | { mode: "rename"; path: string };

const DRAG_TYPE = "application/x-workspace-path";

const indent = (depth: number) => ({
    paddingLeft: 12 + depth * 12,
});

function NameInput({
    initial,
    onSubmit,
    onCancel,
    onChange,
}: {
    initial: string;
    onSubmit: (name: string) => Promise<string | null>;
    onCancel: () => void;
    onChange?: (value: string) => void;
}) {
    const [value, setValue] = useState(initial);
    const [error, setError] = useState<string | null>(null);
    const [submitting, setSubmitting] = useState(false);
    const done = useRef(false);
    const { projectId } = useParams<{ projectId: string }>();

    const commit = async (fromBlur: boolean) => {
        if (done.current || submitting) return;

        const name = value.trim();

        if (!name || name === initial) {
            done.current = true;
            onCancel();
            return;
        }

        setSubmitting(true);

        try {
            const problem = await onSubmit(name);

            if (!problem) {
                done.current = true;
            } else if (fromBlur) {
                done.current = true;
                onCancel();
            } else {
                setError(problem);
            }
        } finally {
            setSubmitting(false);
        }
    };

    return (
        <div className="relative min-w-0 flex-1">
            <input
                autoFocus
                disabled={submitting}
                value={value}
                aria-label="Name"
                spellCheck={false}
                onFocus={(e) => {
                    const dot = initial.lastIndexOf(".");
                    e.target.setSelectionRange(
                        0,
                        dot > 0 ? dot : initial.length
                    );
                }}
                onChange={(e) => {
                    setValue(e.target.value);
                    setValue?.(e.target.value);
                    setError(null);
                }}
                onBlur={() => void commit(true)}
                onClick={(e) => e.stopPropagation()}
                onKeyDown={(e) => {
                    e.stopPropagation();

                    if (e.key === "Enter") void commit(false);

                    if (e.key === "Escape") {
                        done.current = true;
                        onCancel();
                    }
                }}
                className={cn(
                    "w-full rounded-sm border bg-background px-1.5 text-[13px] leading-5 outline-none",
                    error ? "border-destructive" : "border-primary"
                )}
            />

            {error && (
                <p
                    role="alert"
                    className="absolute inset-x-0 top-6 z-10 rounded-sm border border-destructive bg-popover px-2 py-1 text-xs"
                >
                    {error}
                </p>
            )}
        </div>
    );
}

export default function Explorer({ projectName }: { projectName: string }) {
    const files = useFiles((s) => s.files);
    const loading = useFiles((s) => s.loading);
    const error = useFiles((s) => s.error);
    const addFile = useFiles((s) => s.addFile);
    const editFile = useFiles((s) => s.editFile);
    const removeFile = useFiles((s) => s.removeFile);
    const [newFileName, setNewFileName] = useState("");


    const {
        entries,
        expanded,
        activePath,
    } = useWorkspace();

    const {
        createEntry,
        movePath,
        removePath,
        openFile,
        toggleDir,
        expand,
        collapseAll,
        writeFile,
    } = useWorkspace.getState();

    const [selected, setSelected] = useState("");
    const [editing, setEditing] = useState<Editing | null>(null);
    const [deleting, setDeleting] = useState<string | null>(null);
    const [dropTarget, setDropTarget] = useState<string | null>(null);
    const projectId = useFiles((state) => state.projectId);

    const pending = useRef<(() => void) | null>(null);

    const later = (action: () => void) => () => {
        pending.current = action;
    };

    const findFile = (path: string) =>
        files.find((file) => file.path === path);

    const isDirectory = (path: string) =>
        !path || Boolean(findFile(path)?.isDirectory);

    // Return direct children of a directory.
    const getChildren = (dir: string) =>
        files
            .filter((file) => dirname(file.path) === dir)
            .sort((a, b) => {
                if (a.isDirectory !== b.isDirectory) {
                    return a.isDirectory ? -1 : 1;
                }

                return a.name.localeCompare(b.name);
            });

    // Sync fetched backend files into the existing editor workspace.
    useEffect(() => {
        const sorted = [...files].sort(
            (a, b) =>
                a.path.split("/").length - b.path.split("/").length
        );

        for (const file of sorted) {
            if (!entries[file.path]) {
                createEntry(
                    file.path,
                    file.isDirectory ? "dir" : "file"
                );

                if (!file.isDirectory && file.content !== null) {
                    writeFile(file.path, file.content);
                }
            }
        }
    }, [files, entries, createEntry, writeFile]);

    const startCreate = (target: string, type: Entry["type"]) => {
        const parent = isDirectory(target) ? target : dirname(target);

        expand(parent);
        setNewFileName("");
        setEditing({ mode: "create", parent, type });
    };

    const handleCreate = async (
        parent: string,
        type: Entry["type"],
        name: string
    ): Promise<string | null> => {
        const path = parent ? `${parent}/${name}` : name;

        if (files.some((file) => file.path === path)) {
            return "A file or folder with this name already exists.";
        }

        if (!projectId) {
            return "Project information is missing.";
        }

        const parentFile = findFile(parent);

        const localError = createEntry(path, type);
        if (localError) return localError;

        try {
            const payload = {
                name,
                path,
                isDirectory: type === "dir",
                ...(type === "file"
                    ? {
                        language: getLanguageFromFileName(name),
                        content: "",
                    }
                    : {}),
                ...(parentFile ? { parentId: parentFile.id } : {}),
            };

            const created = await addFile(projectId, payload);

            if (!created.isDirectory && created.content !== null) {
                writeFile(path, created.content);
                openFile(path);
            }

            setSelected(path);
            setEditing(null);

            return null;
        } catch (error) {
            console.error("Failed to create file:", error);
            removePath(path);
            return "Failed to create file. Please try again.";
        }
    };

    const handleMove = async (
        from: string,
        to: string
    ): Promise<string | null> => {
        const source = findFile(from);

        if (!source) return "File not found.";

        if (from === to || to.startsWith(`${from}/`)) {
            return "Invalid destination.";
        }

        if (files.some(
            (file) =>
                file.path === to &&
                file.path !== from
        )) {
            return "A file or folder with this name already exists.";
        }

        const affected = files
            .filter(
                (file) =>
                    file.path === from ||
                    file.path.startsWith(`${from}/`)
            )
            .sort(
                (a, b) =>
                    a.path.split("/").length -
                    b.path.split("/").length
            );

        const changes = affected.map((file) => ({
            file,
            newPath: to + file.path.slice(from.length),
        }));

        const localError = movePath(from, to);

        if (localError) return localError;

        try {
            const projectId = source.projectId;

            for (const { file, newPath } of changes) {
                const newName = basename(newPath);

                await editFile(projectId, file.id, {
                    name: newName,
                    path: newPath,
                });
            }

            setSelected(to);
            return null;
        } catch (error) {
            console.error("Failed to move file:", error);

            // Restore local paths if the API operation fails.
            movePath(to, from);

            return "Failed to rename or move. Please try again.";
        }
    };

    // Delete a file or an entire directory tree.
    const handleDelete = async (path: string) => {
        const target = findFile(path);

        if (!target) return;

        const projectId = target.projectId;

        const affected = files
            .filter(
                (file) =>
                    file.path === path ||
                    file.path.startsWith(`${path}/`)
            )
            .sort(
                (a, b) =>
                    b.path.split("/").length -
                    a.path.split("/").length
            );

        try {
            // Delete children before their parent directory.
            for (const file of affected) {
                await removeFile(projectId, file.id);
            }

            removePath(path);
            setSelected("");
            setDeleting(null);
        } catch (error) {
            console.error("Failed to delete file:", error);
            setDeleting(null);
        }
    };

    // Drag and drop.
    const dropHandlers = (dir: string) => ({
        onDragOver: (e: DragEvent) => {
            if (!e.dataTransfer.types.includes(DRAG_TYPE)) return;

            e.preventDefault();
            e.stopPropagation();
            setDropTarget(dir);
        },

        onDrop: (e: DragEvent) => {
            e.preventDefault();
            e.stopPropagation();

            setDropTarget(null);

            const from = e.dataTransfer.getData(DRAG_TYPE);

            if (!from) return;

            const to = `${dir ? `${dir}/` : ""}${basename(from)}`;

            if (dirname(from) !== dir) {
                void handleMove(from, to).then((problem) => {
                    if (problem) console.error(problem);
                    else expand(dir);
                });
            }
        },
    });

    const createRow = (parent: string, depth: number): ReactNode =>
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

                <NameInput
                    initial=""
                    onChange={setNewFileName}
                    onCancel={() => {
                        setEditing(null);
                        setNewFileName("");
                    }}
                    onSubmit={(name) =>
                        handleCreate(editing.parent, editing.type, name)
                    }
                />
            </div>
        );

    const menu = (path: string) => (
        <ContextMenuContent
            onCloseAutoFocus={(e) => {
                if (!pending.current) return;

                e.preventDefault();
                pending.current();
                pending.current = null;
            }}
        >
            <ContextMenuItem
                onSelect={later(() => startCreate(path, "file"))}
            >
                New File
            </ContextMenuItem>

            <ContextMenuItem
                onSelect={later(() => startCreate(path, "dir"))}
            >
                New Folder
            </ContextMenuItem>

            {path && (
                <>
                    <ContextMenuSeparator />

                    <ContextMenuItem
                        onSelect={later(() =>
                            setEditing({ mode: "rename", path })
                        )}
                    >
                        Rename <kbd className="text-xs text-muted">F2</kbd>
                    </ContextMenuItem>

                    <ContextMenuItem
                        className="text-destructive"
                        onSelect={() => setDeleting(path)}
                    >
                        Delete <kbd className="text-xs text-muted">Del</kbd>
                    </ContextMenuItem>
                </>
            )}
        </ContextMenuContent>
    );

    const renderDir = (dir: string, depth: number): ReactNode => (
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
                                    onDragEnd={() => setDropTarget(null)}
                                    {...dropHandlers(
                                        folder ? path : dirname(path)
                                    )}
                                    onContextMenu={() => setSelected(path)}
                                    onClick={(e) => {
                                        e.stopPropagation();
                                        setSelected(path);

                                        if (folder) toggleDir(path);
                                        else openFile(path);
                                    }}
                                    onKeyDown={(e) => {
                                        if (renaming) return;

                                        if (e.key === "F2") {
                                            setEditing({ mode: "rename", path });
                                        } else if (
                                            e.key === "Delete" ||
                                            (e.metaKey && e.key === "Backspace")
                                        ) {
                                            setDeleting(path);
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
                                        (activePath === path || selected === path) &&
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
                                        <NameInput
                                            initial={name}
                                            onCancel={() => setEditing(null)}
                                            onSubmit={async (next) => {
                                                const to = `${dirname(path)
                                                    ? `${dirname(path)}/`
                                                    : ""
                                                    }${next}`;

                                                return handleMove(path, to);
                                            }}
                                        />
                                    ) : (
                                        <span className="truncate">{name}</span>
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

    const actions = [
        {
            label: "New File",
            icon: FilePlus,
            run: () => startCreate(selected, "file"),
        },
        {
            label: "New Folder",
            icon: FolderPlus,
            run: () => startCreate(selected, "dir"),
        },
        {
            label: "Collapse All",
            icon: CopyMinus,
            run: collapseAll,
        },
    ];

    return (
        <div className="flex h-full flex-col bg-panel">
            <div className="flex h-10 shrink-0 items-center justify-between pl-4">
                <span
                    className="truncate text-[11px] font-semibold tracking-wider text-muted-foreground uppercase"
                    title={projectName}
                >
                    {projectName}
                </span>

                <div className="flex">
                    {actions.map(({ label, icon: Icon, run }) => (
                        <Tooltip key={label} label={label}>
                            <Button
                                className="mr-1"
                                size="icon"
                                aria-label={label}
                                onClick={run}
                            >
                                <Icon className="size-4" />
                            </Button>
                        </Tooltip>
                    ))}
                </div>
            </div>

            <ContextMenu>
                <ContextMenuTrigger asChild>
                    <div
                        role="tree"
                        aria-label="Files"
                        className={cn(
                            "min-h-0 flex-1 overflow-auto pb-8",
                            dropTarget === "" && "bg-primary/10"
                        )}
                        onClick={() => setSelected("")}
                        onContextMenu={() => setSelected("")}
                        {...dropHandlers("")}
                    >
                        {loading ? (
                            <p className="p-4 text-xs text-muted-foreground">
                                Loading files...
                            </p>
                        ) : error ? (
                            <p className="p-4 text-xs text-destructive">
                                {error}
                            </p>
                        ) : (
                            renderDir("", 0)
                        )}
                    </div>
                </ContextMenuTrigger>

                {menu("")}
            </ContextMenu>

            <ConfirmDialog
                open={deleting !== null}
                title={`Delete "${basename(deleting ?? "")}"?`}
                description={
                    deleting && isDirectory(deleting)
                        ? "This folder and everything inside it will be permanently deleted."
                        : "This file will be permanently deleted."
                }
                confirmLabel="Delete"
                onClose={() => setDeleting(null)}
                onConfirm={() => {
                    if (deleting) void handleDelete(deleting);
                }}
            />
        </div>
    );
}
