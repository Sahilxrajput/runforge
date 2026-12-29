
"use client";

import { useEffect, useState } from "react";

import { useFiles } from "@/stores/files";
import { useProjects } from "@/stores/projects";
import { flushAll, useWorkspace } from "@/stores/workspace";
import { useWorkspaceRuntime } from "@/stores/workspace-runtime";

import type { FileItem } from "@/types";
import type { Entries } from "@/types/project";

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

export function useWorkbenchProject(projectId: string) {
    const [loadedId, setLoadedId] = useState<string | null>(null);
    const [loadError, setLoadError] = useState(false);

    const project = useProjects((state) =>
        state.projects.find((item) => item.id === projectId)
    );

    const fetchProjectById = useProjects(
        (state) => state.fetchProjectById
    );

    const fetchFiles = useFiles((state) => state.fetchFiles);
    const clearFiles = useFiles((state) => state.clearFiles);

    const openProject = useWorkspace((state) => state.openProject);

    const initializeWorkspace = useWorkspaceRuntime(
        (state) => state.initialize
    );

    // Fetch project metadata if it isn't already in the stores.
    useEffect(() => {
        if (!projectId || project) return;

        void fetchProjectById(projectId);
    }, [projectId, project, fetchProjectById]);

    // Initialize or retrieve the Docker workspace.
    useEffect(() => {
        if (!projectId) return;

        void initializeWorkspace(projectId);
    }, [projectId, initializeWorkspace]);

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
                entries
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

    return {
        project,
        loadedId,
        loadError,
        setLoadError,
    };
}
