import { create } from "zustand";
import {
  createJSONStorage,
  persist,
  type StateStorage,
} from "zustand/middleware";

import { dirname, isWithin, validateName } from "@/lib/paths";
import { getFiles } from "@/services/files";
import { useFiles } from "@/stores/files";
import type { Entries, Entry, ProjectType } from "@/types/project";

const SAVE_DELAY = 800;
const RETRY_DELAY = 3000;

// A path without a status is saved.
export type SaveStatus = "unsaved" | "saving" | "error";

type Workspace = {
  projectId: string | null;
  projectType: ProjectType;
  entries: Entries;
  openTabs: string[];
  activePath: string | null;
  expanded: string[];
  saveStatus: Record<string, SaveStatus>;

  /** Each mutation returns an error message, or null on success. */
  createEntry: (
    path: string,
    type: Entry["type"],
    content?: string,
  ) => string | null;

  movePath: (from: string, to: string) => string | null;
  removePath: (path: string) => void;
  writeFile: (path: string, content: string) => void;

  openFile: (path: string) => void;
  closeTab: (path: string) => void;

  toggleDir: (path: string) => void;
  expand: (path: string) => void;
  collapseAll: () => void;

  /** Returns false if there are unsaved changes. */
  loadProject: (type: ProjectType) => boolean;
  openProject: (
    id: string,
    type: ProjectType,
    entries: Entries,
  ) => Promise<boolean>;
};

export const has = (entries: Entries, path: string): boolean =>
  Object.hasOwn(entries, path);

export const isDir = (entries: Entries, path: string): boolean =>
  path === "" || (has(entries, path) && entries[path].type === "dir");

export const isFile = (entries: Entries, path: string): boolean =>
  has(entries, path) && entries[path].type === "file";

const PROJECT_TYPES: ProjectType[] = [
  "node",
  "javascript",
  "python",
  "java",
  "cpp",
  "react",
];

const isProjectType = (value: unknown): value is ProjectType =>
  typeof value === "string" && PROJECT_TYPES.includes(value as ProjectType);

const inferProjectType = (entries: Entries): ProjectType => {
  const paths = Object.keys(entries);
  const endsWith = (ext: string) => paths.some((path) => path.endsWith(ext));

  if (
    endsWith(".tsx") ||
    endsWith(".jsx") ||
    paths.includes("vite.config.ts")
  ) {
    return "react";
  }

  if (endsWith(".java")) return "java";
  if (endsWith(".cpp")) return "cpp";
  if (endsWith(".py")) return "python";

  return "javascript";
};

const createEmptyWorkspace = (type: ProjectType = "javascript") => ({
  projectId: null as string | null,
  projectType: type,
  entries: {} as Entries,
  openTabs: [] as string[],
  activePath: null as string | null,
  expanded: [] as string[],
  saveStatus: {} as Record<string, SaveStatus>,
});

// Storage should never crash the editor.
const safeStorage: StateStorage = {
  getItem: (key) => {
    try {
      return localStorage.getItem(key);
    } catch {
      return null;
    }
  },
  setItem: (key, value) => {
    try {
      localStorage.setItem(key, value);
    } catch {
      console.warn("Could not save the workspace.");
    }
  },
  removeItem: (key) => {
    try {
      localStorage.removeItem(key);
    } catch {
      // Storage may be unavailable.
    }
  },
};

const expandedDirs = (entries: Entries) =>
  Object.keys(entries).filter((path) => entries[path].type === "dir");

/* ---------------------------------- Autosave ---------------------------------- */

const timers = new Map<string, ReturnType<typeof setTimeout>>();
const queue = new Map<string, Promise<void>>();

const setStatus = (path: string, status?: SaveStatus) =>
  useWorkspace.setState((state) => {
    const saveStatus = { ...state.saveStatus };
    if (status) saveStatus[path] = status;
    else delete saveStatus[path];
    return { saveStatus };
  });

const cancel = (path: string) => {
  clearTimeout(timers.get(path));
  timers.delete(path);
};

// Every file has its own debounce timer.
const schedule = (path: string, delay = SAVE_DELAY) => {
  cancel(path);
  timers.set(
    path,
    setTimeout(() => void flushFile(path), delay),
  );
};

async function save(path: string): Promise<void> {
  const { projectId, entries, saveStatus } = useWorkspace.getState();
  const entry = entries[path];

  if (!projectId || !saveStatus[path] || entry?.type !== "file") return;

  const { content } = entry;
  setStatus(path, "saving");

  try {
    const store = useFiles.getState();
    let target =
      store.projectId === projectId
        ? store.files.find((f) => f.path === path)
        : undefined;
    // The store may hold another project's list, or still be loading.
    target ??= (await getFiles(projectId)).find((f) => f.path === path);
    if (!target) throw new Error(`No server file for ${path}`);

    await store.editFile(projectId, target.id, { content });

    const latest = useWorkspace.getState();
    const current = latest.entries[path];
    // The project changed, or the file was moved or deleted.
    if (latest.projectId !== projectId || current?.type !== "file") return;

    setStatus(path, current.content === content ? undefined : "unsaved");
  } catch {
    const latest = useWorkspace.getState();
    if (latest.projectId !== projectId || !latest.saveStatus[path]) return;

    setStatus(path, "error");
    schedule(path, RETRY_DELAY);
  }
}

/** Save a file now. Saves for the same file run one after another. */
export function flushFile(path: string): Promise<void> {
  cancel(path);
  const job = (queue.get(path) ?? Promise.resolve()).then(() => save(path));
  queue.set(path, job);
  return job;
}

export const flushAll = () =>
  Promise.all(Object.keys(useWorkspace.getState().saveStatus).map(flushFile));

/* ----------------------------------- Store ------------------------------------ */

export const useWorkspace = create<Workspace>()(
  persist(
    (set, get) => ({
      ...createEmptyWorkspace(),

      // Load a fresh project template.
      loadProject: (type) => {
        if (!isProjectType(type)) return false;
        if (Object.keys(get().saveStatus).length > 0) return false;

        set(createEmptyWorkspace(type));
        return true;
      },

      // Open a saved project with entries fetched from the server.
      openProject: async (id, type, serverEntries) => {
        const sameProject = get().projectId === id;
        const dirty = sameProject ? Object.keys(get().saveStatus) : [];

        await flushAll();

        if (Object.keys(get().saveStatus).length > 0) return false;

        const state = get();
        const entries: Entries = { ...serverEntries };

        // Preserve pending changes from the same project.
        for (const path of dirty) {
          if (has(entries, path) && has(state.entries, path)) {
            entries[path] = state.entries[path];
          }
        }

        const openTabs = sameProject
          ? state.openTabs.filter((path) => isFile(entries, path))
          : [];

        set({
          projectId: id,
          projectType: type,
          entries,
          openTabs,
          activePath:
            sameProject && state.activePath && isFile(entries, state.activePath)
              ? state.activePath
              : null,
          expanded: sameProject
            ? state.expanded.filter((path) => isDir(entries, path))
            : expandedDirs(entries),
          saveStatus: {},
        });

        return true;
      },

      // Create a file or directory.
      createEntry: (path, type, content = "") => {
        const { entries } = get();

        if (!path || path.endsWith("/")) return "Invalid file or folder name";

        const invalid = validateName(path.slice(path.lastIndexOf("/") + 1));
        if (invalid) return invalid;

        if (!isDir(entries, dirname(path))) {
          return "Parent folder does not exist";
        }
        if (has(entries, path)) {
          return "A file or folder with that name already exists";
        }

        set({
          entries: {
            ...entries,
            [path]:
              type === "dir" ? { type: "dir" } : { type: "file", content },
          },
        });
        return null;
      },

      // Move or rename a file or directory.
      movePath: (from, to) => {
        const { entries, openTabs, activePath, expanded, saveStatus } = get();

        if (from === to) return null;
        if (!has(entries, from)) return "Source does not exist";
        if (!to || to.endsWith("/")) return "Invalid destination";

        const invalid = validateName(to.slice(to.lastIndexOf("/") + 1));
        if (invalid) return invalid;

        if (has(entries, to)) {
          return "A file or folder with that name already exists";
        }
        if (isWithin(to, from)) return "Cannot move a folder into itself";
        if (!isDir(entries, dirname(to))) {
          return "Parent folder does not exist";
        }

        const rename = (path: string) =>
          isWithin(path, from) ? to + path.slice(from.length) : path;

        set({
          entries: Object.fromEntries(
            Object.entries(entries).map(([p, e]) => [rename(p), e]),
          ),
          openTabs: openTabs.map(rename),
          activePath: activePath ? rename(activePath) : null,
          expanded: expanded.map(rename),
          saveStatus: Object.fromEntries(
            Object.entries(saveStatus).map(([p, s]) => [rename(p), s]),
          ),
        });

        // Move pending saves to the new paths.
        Object.keys(saveStatus)
          .filter((p) => isWithin(p, from))
          .forEach((p) => {
            cancel(p);
            schedule(rename(p));
          });

        return null;
      },

      // Delete a file or an entire directory tree.
      removePath: (path) => {
        const { entries, openTabs, activePath, expanded, saveStatus } = get();

        if (!has(entries, path)) return;

        const keep = (item: string) => !isWithin(item, path);
        const nextTabs = openTabs.filter(keep);

        Object.keys(saveStatus)
          .filter((p) => !keep(p))
          .forEach(cancel);

        set({
          entries: Object.fromEntries(
            Object.entries(entries).filter(([p]) => keep(p)),
          ),
          openTabs: nextTabs,
          activePath:
            activePath && keep(activePath)
              ? activePath
              : (nextTabs.at(-1) ?? null),
          expanded: expanded.filter(keep),
          saveStatus: Object.fromEntries(
            Object.entries(saveStatus).filter(([p]) => keep(p)),
          ),
        });
      },

      // Update file contents instantly, then autosave.
      writeFile: (path, content) => {
        const { entries, projectId } = get();
        const entry = entries[path];

        if (entry?.type !== "file" || entry.content === content) return;

        set({ entries: { ...entries, [path]: { type: "file", content } } });

        if (projectId) {
          setStatus(path, "unsaved");
          schedule(path);
        }
      },

      // Open a file, saving the one being left.
      openFile: (path) => {
        const { entries, activePath } = get();

        if (!isFile(entries, path)) return;
        if (activePath && activePath !== path) void flushFile(activePath);

        set((state) => ({
          activePath: path,
          openTabs: state.openTabs.includes(path)
            ? state.openTabs
            : [...state.openTabs, path],
        }));
      },

      // Close an editor tab, saving it first.
      closeTab: (path) => {
        const { openTabs, activePath } = get();
        const index = openTabs.indexOf(path);

        if (index === -1) return;
        void flushFile(path);

        const nextTabs = openTabs.filter((item) => item !== path);

        set({
          openTabs: nextTabs,
          activePath:
            activePath === path
              ? (nextTabs[Math.min(index, nextTabs.length - 1)] ?? null)
              : activePath,
        });
      },

      // Expand or collapse a directory.
      toggleDir: (path) => {
        if (path === "" || !isDir(get().entries, path)) return;

        set((state) => ({
          expanded: state.expanded.includes(path)
            ? state.expanded.filter((item) => item !== path)
            : [...state.expanded, path],
        }));
      },

      // Expand a directory.
      expand: (path) => {
        if (!path || !isDir(get().entries, path)) return;

        set((state) =>
          state.expanded.includes(path)
            ? state
            : { expanded: [...state.expanded, path] },
        );
      },

      collapseAll: () => set({ expanded: [] }),
    }),

    {
      name: "code-editor:workspace",
      storage: createJSONStorage(() => safeStorage),
      version: 3,

      // Preserve old workspace data during migration.
      migrate: (persistedState) => {
        const state = persistedState as Partial<Workspace>;

        let projectType = state.projectType;

        // Convert IDs from the old frontend template system.
        if (projectType === ("js" as ProjectType)) {
          projectType = "javascript";
        } else if (projectType === ("py" as ProjectType)) {
          projectType = "python";
        }

        return {
          ...state,
          projectType: isProjectType(projectType)
            ? projectType
            : inferProjectType(state.entries ?? {}),
        } as Workspace;
      },

      partialize: (state) => ({
        projectId: state.projectId,
        projectType: state.projectType,
        entries: state.entries,
        openTabs: state.openTabs,
        activePath: state.activePath,
        expanded: state.expanded,
        saveStatus: state.saveStatus,
      }),
    },
  ),
);

export { join } from "@/lib/paths";
