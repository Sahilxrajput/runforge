import { create } from "zustand";

import { createFile, deleteFile, getFiles, updateFile } from "@/services/files";
import type { CreateFileInput, FileItem, UpdateFileInput } from "@/types";

interface FilesState {
  projectId: string | null;
  files: FileItem[];
  loading: boolean;
  error: string | null;

  setProjectId: (id: string) => void;
  fetchFiles: (projectId: string) => Promise<void>;
  addFile: (projectId: string, payload: CreateFileInput) => Promise<FileItem>;
  editFile: (
    projectId: string,
    fileId: string,
    payload: UpdateFileInput,
  ) => Promise<void>;
  removeFile: (projectId: string, fileId: string) => Promise<void>;
  clearFiles: () => void;
}

export const useFiles = create<FilesState>((set, get) => ({
  projectId: null,
  files: [],
  loading: false,
  error: null,

  setProjectId: (id) => set({ projectId: id }),

  fetchFiles: async (projectId) => {
    set((state) => ({
      projectId,
      files: state.projectId === projectId ? state.files : [],
      loading: true,
      error: null,
    }));

    try {
      const files = await getFiles(projectId);
      // Ignore a slow response for a project we already left.
      if (get().projectId !== projectId) return;

      set({ files, loading: false });
    } catch (error) {
      if (get().projectId !== projectId) return;

      console.error("Failed to fetch files:", error);
      set({ error: "Failed to load files", loading: false });
    }
  },

  addFile: async (projectId, payload) => {
    const file = await createFile(projectId, payload);

    if (get().projectId === projectId) {
      set((state) => ({ files: [...state.files, file] }));
    }
    return file;
  },

  editFile: async (projectId, fileId, payload) => {
    const updatedFile = await updateFile(projectId, fileId, payload);

    if (get().projectId === projectId) {
      set((state) => ({
        files: state.files.map((file) =>
          file.id === fileId ? updatedFile : file,
        ),
      }));
    }
  },

  removeFile: async (projectId, fileId) => {
    await deleteFile(projectId, fileId);

    if (get().projectId === projectId) {
      set((state) => ({
        files: state.files.filter((file) => file.id !== fileId),
      }));
    }
  },

  clearFiles: () =>
    set({ projectId: null, files: [], loading: false, error: null }),
}));
