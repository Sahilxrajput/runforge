
"use client";

import { useEffect, useState } from "react";

import { ConfirmDialog } from "@/components/ui/alert-dialog";

import { basename } from "@/lib/paths";

import { useWorkspace } from "@/stores/workspace";
import { useFiles } from "@/stores/files";

import { getLanguageFromFileName } from "@/lib/file-language";

import type { Entry } from "@/types";

import ExplorerNameInput from "./ExplorerNameInput";
import ExplorerToolbar from "./ExplorerToolbar";
import FileTree from "./FileTree";

import type { Editing } from "../types/explorer.types";

interface ExplorerProps {
    projectName: string;
}

export default function Explorer({ projectName }: ExplorerProps) {
    // Backend file state.
    const files = useFiles((state) => state.files);
    const loading = useFiles((state) => state.loading);
    const error = useFiles((state) => state.error);
    const projectId = useFiles((state) => state.projectId);

    const addFile = useFiles((state) => state.addFile);
    const editFile = useFiles((state) => state.editFile);
    const removeFile = useFiles((state) => state.removeFile);

    // Workspace state.
    const entries = useWorkspace((state) => state.entries);

    const {
        createEntry,
        movePath,
        removePath,
        openFile,
        expand,
        collapseAll,
        writeFile,
    } = useWorkspace.getState();

    // Explorer UI state.
    const [selected, setSelected] = useState("");
    const [editing, setEditing] = useState<Editing | null>(null);
    const [deleting, setDeleting] = useState<string | null>(null);
    const [dropTarget, setDropTarget] = useState<string | null>(null);
    const [newFileName, setNewFileName] = useState("");

    const findFile = (path: string) =>
        files.find((file) => file.path === path);

    const isDirectory = (path: string) =>
        !path || Boolean(findFile(path)?.isDirectory);

    // Sync fetched backend files into the editor workspace.
    useEffect(() => {
        const sorted = [...files].sort(
            (a, b) =>
                a.path.split("/").length -
                b.path.split("/").length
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

    // Start creating a file or folder.
    const startCreate = (
        target: string,
        type: Entry["type"]
    ) => {
        const parent = isDirectory(target)
            ? target
            : target.split("/").slice(0, -1).join("/");

        expand(parent);
        setNewFileName("");
        setEditing({ mode: "create", parent, type });
    };

    // Create a file or folder.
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
                ...(parentFile
                    ? { parentId: parentFile.id }
                    : {}),
            };

            const created = await addFile(projectId, payload);

            if (!created.isDirectory && created.content !== null) {
                writeFile(path, created.content);
                openFile(path);
            }

            setSelected(path);
            setEditing(null);
            setNewFileName("");

            return null;
        } catch (error) {
            console.error("Failed to create file:", error);

            removePath(path);

            return "Failed to create file. Please try again.";
        }
    };

    // Rename or move a file/folder.
    const handleMove = async (
        from: string,
        to: string
    ): Promise<string | null> => {
        const source = findFile(from);

        if (!source) return "File not found.";

        if (!projectId) {
            return "Project information is missing.";
        }

        if (from === to || to.startsWith(`${from}/`)) {
            return "Invalid destination.";
        }

        if (
            files.some(
                (file) => file.path === to && file.path !== from
            )
        ) {
            return "A file or folder with this name already exists.";
        }

        const localError = movePath(from, to);

        if (localError) return localError;

        try {
            await editFile(projectId, source.id, {
                name: basename(to),
                path: to,
            });

            setSelected(to);
            setEditing(null);

            return null;
        } catch (error) {
            console.error("Failed to move file:", error);

            movePath(to, from);

            return "Failed to rename or move. Please try again.";
        }
    };

    // Delete a file or complete directory tree.
    const handleDelete = async (path: string) => {
        const target = findFile(path);

        if (!target) return;

        if (!projectId) {
            console.error("Project information is missing.");
            return;
        }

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

    return (
        <div className="flex h-full flex-col bg-panel">
            {/* Explorer header */}
            <div className="flex h-10 shrink-0 items-center justify-between pl-4">
                <span
                    className="truncate text-[11px] font-semibold tracking-wider text-muted-foreground uppercase"
                    title={projectName}
                >
                    {projectName}
                </span>

                <ExplorerToolbar
                    onNewFile={() => startCreate(selected, "file")}
                    onNewFolder={() => startCreate(selected, "dir")}
                    onCollapseAll={collapseAll}
                />
            </div>

            {/* File tree */}
            {loading ? (
                <div className="min-h-0 flex-1">
                    <p className="p-4 text-xs text-muted-foreground">
                        Loading files...
                    </p>
                </div>
            ) : error ? (
                <div className="min-h-0 flex-1">
                    <p className="p-4 text-xs text-destructive">
                        {error}
                    </p>
                </div>
            ) : (
                <FileTree
                    files={files}
                    selected={selected}
                    editing={editing}
                    newFileName={newFileName}
                    dropTarget={dropTarget}
                    onSelect={setSelected}
                    onSetEditing={setEditing}
                    onSetNewFileName={setNewFileName}
                    onSetDeleting={setDeleting}
                    onSetDropTarget={setDropTarget}
                    onCreate={handleCreate}
                    onMove={handleMove}
                    onStartCreate={startCreate}
                />
            )}

            {/* Delete confirmation */}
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
                    if (deleting) {
                        void handleDelete(deleting);
                    }
                }}
            />
        </div>
    );
}
