// import { create } from "zustand";
// import { getFiles, createFile, updateFile, deleteFile } from "@/services/files";

// import type { FileItem, CreateFileInput, UpdateFileInput } from "@/types";

// interface FilesState {
//   files: FileItem[];
//   loading: boolean;
//   error: string | null;

//   fetchFiles: (projectId: string) => Promise<void>;
//   addFile: (projectId: string, payload: CreateFileInput) => Promise<FileItem>;
//   editFile: (
//     projectId: string,
//     fileId: string,
//     payload: UpdateFileInput,
//   ) => Promise<void>;
//   removeFile: (projectId: string, fileId: string) => Promise<void>;
//   clearFiles: () => void;
// }

// export const useFiles = create<FilesState>((set) => ({
//   files: [],
//   loading: false,
//   error: null,

//   fetchFiles: async (projectId) => {
//     try {
//       set({ loading: true, error: null });

//       const files = await getFiles(projectId);

//       set({ files, loading: false });
//     } catch (error) {
//       console.error("Failed to fetch files:", error);

//       set({
//         error: "Failed to load files",
//         loading: false,
//       });
//     }
//   },

//   addFile: async (projectId, payload) => {
//     const file = await createFile(projectId, payload);

//     set((state) => ({
//       files: [...state.files, file],
//     }));

//     return file;
//   },

//   editFile: async (projectId, fileId, payload) => {
//     const updatedFile = await updateFile(projectId, fileId, payload);

//     set((state) => ({
//       files: state.files.map((file) =>
//         file.id === fileId ? updatedFile : file,
//       ),
//     }));
//   },

//   removeFile: async (projectId, fileId) => {
//     await deleteFile(projectId, fileId);

//     set((state) => ({
//       files: state.files.filter((file) => file.id !== fileId),
//     }));
//   },

//   clearFiles: () =>
//     set({
//       files: [],
//       loading: false,
//       error: null,
//     }),
// }));


import { create } from "zustand";
import { getFiles, createFile, updateFile, deleteFile } from "@/services/files";

import type { FileItem, CreateFileInput, UpdateFileInput } from "@/types";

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

export const useFiles = create<FilesState>((set) => ({
  projectId: null,
  files: [],
  loading: false,
  error: null,

  setProjectId: (id) => set({ projectId: id }),

  fetchFiles: async (projectId) => {
    try {
      set({
        projectId,
        loading: true,
        error: null,
      });

      const files = await getFiles(projectId);

      set({
        files,
        loading: false,
      });
    } catch (error) {
      console.error("Failed to fetch files:", error);

      set({
        error: "Failed to load files",
        loading: false,
      });
    }
  },

  addFile: async (projectId, payload) => {
    const file = await createFile(projectId, payload);

    set((state) => ({
      files: [...state.files, file],
    }));

    return file;
  },

  editFile: async (projectId, fileId, payload) => {
    const updatedFile = await updateFile(projectId, fileId, payload);

    set((state) => ({
      files: state.files.map((file) =>
        file.id === fileId ? updatedFile : file,
      ),
    }));
  },

  removeFile: async (projectId, fileId) => {
    await deleteFile(projectId, fileId);

    set((state) => ({
      files: state.files.filter((file) => file.id !== fileId),
    }));
  },

  clearFiles: () =>
    set({
      projectId: null,
      files: [],
      loading: false,
      error: null,
    }),
}));
