// import { create } from "zustand";
// import { createJSONStorage, persist, type StateStorage } from "zustand/middleware";
// import { dirname, isWithin, join, validateName } from "@/lib/paths";
// import { Entries, Entry } from "@/types/project";
// import { PROJECT_TEMPLATES } from "@/lib/project-templates";

// type Workspace = {
//   entries: Entries;
//   openTabs: string[];
//   activePath: string | null;
//   expanded: string[];
//   /** Each mutation returns an error message, or null on success. */
//   createEntry: (path: string, type: Entry["type"], content?: string) => string | null;
//   movePath: (from: string, to: string) => string | null;
//   removePath: (path: string) => void;
//   writeFile: (path: string, content: string) => void;
//   openFile: (path: string) => void;
//   closeTab: (path: string) => void;
//   toggleDir: (path: string) => void;
//   expand: (path: string) => void;
//   collapseAll: () => void;
// };

// const file = (content: string): Entry => ({ type: "file", content });

// const SEED: Entries = {
//   src: { type: "dir" },
//   "src/utils": { type: "dir" },
//   "src/main.py": file(`from utils.greet import greet

// class Server:
//     """A tiny example class."""

//     def __init__(self, port: int = 8000):
//         self.port = port

//     def start(self) -> None:
//         print(greet("developer"))
//         print(f"Listening on port {self.port}")

// if __name__ == "__main__":
//     Server().start()
// `),
//   "src/utils/greet.py": file(`def greet(name: str) -> str:
//     # Return a friendly greeting
//     return f"Hello, {name}!"
// `),
//   "index.js": file(`const items = [1, 2, 3];
// const total = items.reduce((sum, n) => sum + n, 0);
// console.log(\`Total: \${total}\`);
// `),
//   "package.json": file(`{\n  "name": "demo",\n  "version": "1.0.0"\n}\n`),
//   "README.md": file(`# Demo workspace\n\nRight-click in the explorer to create, rename or delete.\n`),
// };

// export const has = (entries: Entries, path: string) => Object.hasOwn(entries, path);
// export const isDir = (entries: Entries, path: string) =>
//   path === "" || (has(entries, path) && entries[path].type === "dir");

// // Storage can be unavailable or full (private mode, quota), so never let it throw.
// const safeStorage: StateStorage = {
//   getItem: (key) => {
//     try {
//       return localStorage.getItem(key);
//     } catch {
//       return null;
//     }
//   },
//   setItem: (key, value) => {
//     try {
//       localStorage.setItem(key, value);
//     } catch {
//       console.warn("Could not save the workspace");
//     }
//   },
//   removeItem: (key) => {
//     try {
//       localStorage.removeItem(key);
//     } catch {
//       /* nothing to do */
//     }
//   },
// };

// export const useWorkspace = create<Workspace>()(
//   persist(
//     (set, get) => ({
//       entries: SEED,
//       openTabs: ["src/main.py"],
//       activePath: "src/main.py",
//       expanded: ["src"],

//       createEntry: (path, type, content = "") => {
//         const { entries } = get();
//         const invalid = validateName(path.slice(path.lastIndexOf("/") + 1));
//         if (invalid) return invalid;
//         if (!isDir(entries, dirname(path))) return "Parent folder does not exist";
//         if (has(entries, path)) return "A file or folder with that name already exists";
//         set({ entries: { ...entries, [path]: type === "dir" ? { type } : { type, content } } });
//         return null;
//       },

//       movePath: (from, to) => {
//         const { entries, openTabs, activePath, expanded } = get();
//         if (from === to) return null;
//         const invalid = validateName(to.slice(to.lastIndexOf("/") + 1));
//         if (invalid) return invalid;
//         if (!has(entries, from)) return "Source does not exist";
//         if (has(entries, to)) return "A file or folder with that name already exists";
//         if (isWithin(to, from)) return "Cannot move a folder into itself";
//         if (!isDir(entries, dirname(to))) return "Parent folder does not exist";

//         const rename = (p: string) => (isWithin(p, from) ? to + p.slice(from.length) : p);
//         set({
//           entries: Object.fromEntries(Object.entries(entries).map(([p, e]) => [rename(p), e])),
//           openTabs: openTabs.map(rename),
//           activePath: activePath && rename(activePath),
//           expanded: expanded.map(rename),
//         });
//         return null;
//       },

//       removePath: (path) => {
//         const { entries, openTabs, activePath, expanded } = get();
//         const keep = (p: string) => !isWithin(p, path);
//         const tabs = openTabs.filter(keep);
//         set({
//           entries: Object.fromEntries(Object.entries(entries).filter(([p]) => keep(p))),
//           openTabs: tabs,
//           activePath: activePath && keep(activePath) ? activePath : (tabs.at(-1) ?? null),
//           expanded: expanded.filter(keep),
//         });
//       },

//       writeFile: (path, content) => {
//         const { entries } = get();
//         if (!has(entries, path) || entries[path].type !== "file") return;
//         set({ entries: { ...entries, [path]: file(content) } });
//       },

//       openFile: (path) =>
//         set((s) => ({
//           activePath: path,
//           openTabs: s.openTabs.includes(path) ? s.openTabs : [...s.openTabs, path],
//         })),

//       closeTab: (path) =>
//         set((s) => {
//           const index = s.openTabs.indexOf(path);
//           const openTabs = s.openTabs.filter((p) => p !== path);
//           return {
//             openTabs,
//             activePath:
//               s.activePath === path
//                 ? (openTabs[Math.min(index, openTabs.length - 1)] ?? null)
//                 : s.activePath,
//           };
//         }),

//       toggleDir: (path) =>
//         set((s) => ({
//           expanded: s.expanded.includes(path)
//             ? s.expanded.filter((p) => p !== path)
//             : [...s.expanded, path],
//         })),

//       expand: (path) =>
//         set((s) => (!path || s.expanded.includes(path) ? s : { expanded: [...s.expanded, path] })),

//       collapseAll: () => set({ expanded: [] }),
//     }),
//     { name: "code-editor:workspace", storage: createJSONStorage(() => safeStorage) },
//   ),
// );

// export { join };

import { create } from "zustand";
import {
  createJSONStorage,
  persist,
  type StateStorage,
} from "zustand/middleware";

import { dirname, isWithin, validateName } from "@/lib/paths";
import { PROJECT_TEMPLATES } from "@/lib/project-templates";
import type { Entries, Entry, ProjectType } from "@/types/project";


type Workspace = {
  projectType: ProjectType;
  entries: Entries;
  openTabs: string[];
  activePath: string | null;
  expanded: string[];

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

  loadProject: (type: ProjectType) => void;
};

const file = (content: string): Entry => ({
  type: "file",
  content,
});

export const has = (entries: Entries, path: string): boolean =>
  Object.hasOwn(entries, path);

export const isDir = (entries: Entries, path: string): boolean =>
  path === "" || (has(entries, path) && entries[path].type === "dir");

export const isFile = (entries: Entries, path: string): boolean =>
  has(entries, path) && entries[path].type === "file";

const isProjectType = (value: unknown): value is ProjectType =>
  typeof value === "string" && Object.hasOwn(PROJECT_TEMPLATES, value);

const inferProjectType = (entries: Entries): ProjectType => {
  const paths = Object.keys(entries);

  if (
    paths.some(
      (path) =>
        path.endsWith(".tsx") ||
        path.endsWith(".jsx") ||
        path === "vite.config.ts",
    )
  ) {
    return "react";
  }

  if (paths.some((path) => path.endsWith(".java"))) return "java";
  if (paths.some((path) => path.endsWith(".cpp"))) return "cpp";
  if (paths.some((path) => path.endsWith(".py"))) return "py";

  return "js";
};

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

const initialType: ProjectType = "js";

const initialTemplate = PROJECT_TEMPLATES[initialType];

const createInitialState = () => ({
  projectType: initialType,
  entries: { ...initialTemplate.entries },
  openTabs: [initialTemplate.entryFile],
  activePath: initialTemplate.entryFile,
  expanded: Object.keys(initialTemplate.entries).filter(
    (path) => initialTemplate.entries[path].type === "dir",
  ),
});

export const useWorkspace = create<Workspace>()(
  persist(
    (set, get) => ({
      ...createInitialState(),

      // Load a fresh project template.
      loadProject: (type) => {
        const template = PROJECT_TEMPLATES[type];

        if (!template) return;

        const entries = structuredClone(template.entries);

        set({
          projectType: type,
          entries,
          openTabs: [template.entryFile],
          activePath: template.entryFile,
          expanded: Object.keys(entries).filter(
            (path) => entries[path].type === "dir",
          ),
        });
      },

      // Create a file or directory.
      createEntry: (path, type, content = "") => {
        const { entries } = get();

        if (!path || path.endsWith("/")) {
          return "Invalid file or folder name";
        }

        const name = path.slice(path.lastIndexOf("/") + 1);
        const invalid = validateName(name);

        if (invalid) return invalid;

        const parent = dirname(path);

        if (!isDir(entries, parent)) {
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

      // Move or rename a file/directory.
      movePath: (from, to) => {
        const { entries, openTabs, activePath, expanded } = get();

        if (from === to) return null;

        if (!has(entries, from)) {
          return "Source does not exist";
        }

        if (!to || to.endsWith("/")) {
          return "Invalid destination";
        }

        const name = to.slice(to.lastIndexOf("/") + 1);
        const invalid = validateName(name);

        if (invalid) return invalid;

        if (has(entries, to)) {
          return "A file or folder with that name already exists";
        }

        if (isWithin(to, from)) {
          return "Cannot move a folder into itself";
        }

        if (!isDir(entries, dirname(to))) {
          return "Parent folder does not exist";
        }

        const rename = (path: string) =>
          isWithin(path, from) ? to + path.slice(from.length) : path;

        const nextEntries = Object.fromEntries(
          Object.entries(entries).map(([path, entry]) => [rename(path), entry]),
        );

        set({
          entries: nextEntries,
          openTabs: openTabs.map(rename),
          activePath: activePath ? rename(activePath) : null,
          expanded: expanded.map(rename),
        });

        return null;
      },

      // Delete a file or an entire directory tree.
      removePath: (path) => {
        const { entries, openTabs, activePath, expanded } = get();

        if (!has(entries, path)) return;

        const keep = (item: string) => !isWithin(item, path);

        const nextEntries = Object.fromEntries(
          Object.entries(entries).filter(([item]) => keep(item)),
        );

        const nextTabs = openTabs.filter(keep);

        set({
          entries: nextEntries,
          openTabs: nextTabs,
          activePath:
            activePath && keep(activePath)
              ? activePath
              : (nextTabs.at(-1) ?? null),
          expanded: expanded.filter(keep),
        });
      },

      // Update file contents.
      writeFile: (path, content) => {
        const { entries } = get();

        if (!isFile(entries, path)) return;

        set({
          entries: {
            ...entries,
            [path]: file(content),
          },
        });
      },

      // Open a file in the editor.
      openFile: (path) => {
        const { entries } = get();

        if (!isFile(entries, path)) return;

        set((state) => ({
          activePath: path,
          openTabs: state.openTabs.includes(path)
            ? state.openTabs
            : [...state.openTabs, path],
        }));
      },

      // Close an editor tab.
      closeTab: (path) => {
        set((state) => {
          const index = state.openTabs.indexOf(path);

          if (index === -1) return state;

          const openTabs = state.openTabs.filter((item) => item !== path);

          return {
            openTabs,
            activePath:
              state.activePath === path
                ? (openTabs[Math.min(index, openTabs.length - 1)] ?? null)
                : state.activePath,
          };
        });
      },

      // Expand or collapse a directory.
      toggleDir: (path) => {
        const { entries } = get();

        if (!isDir(entries, path) || path === "") return;

        set((state) => ({
          expanded: state.expanded.includes(path)
            ? state.expanded.filter((item) => item !== path)
            : [...state.expanded, path],
        }));
      },

      // Expand a directory.
      expand: (path) => {
        const { entries } = get();

        if (!path || !isDir(entries, path)) return;

        set((state) =>
          state.expanded.includes(path)
            ? state
            : {
                expanded: [...state.expanded, path],
              },
        );
      },

      // Collapse every directory.
      collapseAll: () => set({ expanded: [] }),
    }),

    {
      name: "code-editor:workspace",
      storage: createJSONStorage(() => safeStorage),
      version: 2,

      // Preserve old workspace data during migration.
      migrate: (persistedState, version) => {
        const state = persistedState as Partial<Workspace>;

        if (version < 2) {
          const entries = state.entries ?? {};
          const projectType = isProjectType(state.projectType)
            ? state.projectType
            : inferProjectType(entries);

          return {
            ...state,
            projectType,
          } as Workspace;
        }

        return {
          ...state,
          projectType: isProjectType(state.projectType)
            ? state.projectType
            : inferProjectType(state.entries ?? {}),
        } as Workspace;
      },

      partialize: (state) => ({
        projectType: state.projectType,
        entries: state.entries,
        openTabs: state.openTabs,
        activePath: state.activePath,
        expanded: state.expanded,
      }),
    },
  ),
);

export { join } from "@/lib/paths";