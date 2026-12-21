import { create } from "zustand";
import { createJSONStorage, persist, type StateStorage } from "zustand/middleware";
import { dirname, isWithin, join, validateName } from "@/lib/paths";

export type Entry = { type: "file"; content: string } | { type: "dir" };
export type Entries = Record<string, Entry>;

type Workspace = {
  entries: Entries;
  openTabs: string[];
  activePath: string | null;
  expanded: string[];
  /** Each mutation returns an error message, or null on success. */
  createEntry: (path: string, type: Entry["type"], content?: string) => string | null;
  movePath: (from: string, to: string) => string | null;
  removePath: (path: string) => void;
  writeFile: (path: string, content: string) => void;
  openFile: (path: string) => void;
  closeTab: (path: string) => void;
  toggleDir: (path: string) => void;
  expand: (path: string) => void;
  collapseAll: () => void;
};

const file = (content: string): Entry => ({ type: "file", content });

const SEED: Entries = {
  src: { type: "dir" },
  "src/utils": { type: "dir" },
  "src/main.py": file(`from utils.greet import greet


class Server:
    """A tiny example class."""

    def __init__(self, port: int = 8000):
        self.port = port

    def start(self) -> None:
        print(greet("developer"))
        print(f"Listening on port {self.port}")


if __name__ == "__main__":
    Server().start()
`),
  "src/utils/greet.py": file(`def greet(name: str) -> str:
    # Return a friendly greeting
    return f"Hello, {name}!"
`),
  "index.js": file(`const items = [1, 2, 3];
const total = items.reduce((sum, n) => sum + n, 0);
console.log(\`Total: \${total}\`);
`),
  "package.json": file(`{\n  "name": "demo",\n  "version": "1.0.0"\n}\n`),
  "README.md": file(`# Demo workspace\n\nRight-click in the explorer to create, rename or delete.\n`),
};

export const has = (entries: Entries, path: string) => Object.hasOwn(entries, path);
export const isDir = (entries: Entries, path: string) =>
  path === "" || (has(entries, path) && entries[path].type === "dir");

// Storage can be unavailable or full (private mode, quota), so never let it throw.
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
      console.warn("Could not save the workspace");
    }
  },
  removeItem: (key) => {
    try {
      localStorage.removeItem(key);
    } catch {
      /* nothing to do */
    }
  },
};

export const useWorkspace = create<Workspace>()(
  persist(
    (set, get) => ({
      entries: SEED,
      openTabs: ["src/main.py"],
      activePath: "src/main.py",
      expanded: ["src"],

      createEntry: (path, type, content = "") => {
        const { entries } = get();
        const invalid = validateName(path.slice(path.lastIndexOf("/") + 1));
        if (invalid) return invalid;
        if (!isDir(entries, dirname(path))) return "Parent folder does not exist";
        if (has(entries, path)) return "A file or folder with that name already exists";
        set({ entries: { ...entries, [path]: type === "dir" ? { type } : { type, content } } });
        return null;
      },

      movePath: (from, to) => {
        const { entries, openTabs, activePath, expanded } = get();
        if (from === to) return null;
        const invalid = validateName(to.slice(to.lastIndexOf("/") + 1));
        if (invalid) return invalid;
        if (!has(entries, from)) return "Source does not exist";
        if (has(entries, to)) return "A file or folder with that name already exists";
        if (isWithin(to, from)) return "Cannot move a folder into itself";
        if (!isDir(entries, dirname(to))) return "Parent folder does not exist";

        const rename = (p: string) => (isWithin(p, from) ? to + p.slice(from.length) : p);
        set({
          entries: Object.fromEntries(Object.entries(entries).map(([p, e]) => [rename(p), e])),
          openTabs: openTabs.map(rename),
          activePath: activePath && rename(activePath),
          expanded: expanded.map(rename),
        });
        return null;
      },

      removePath: (path) => {
        const { entries, openTabs, activePath, expanded } = get();
        const keep = (p: string) => !isWithin(p, path);
        const tabs = openTabs.filter(keep);
        set({
          entries: Object.fromEntries(Object.entries(entries).filter(([p]) => keep(p))),
          openTabs: tabs,
          activePath: activePath && keep(activePath) ? activePath : (tabs.at(-1) ?? null),
          expanded: expanded.filter(keep),
        });
      },

      writeFile: (path, content) => {
        const { entries } = get();
        if (!has(entries, path) || entries[path].type !== "file") return;
        set({ entries: { ...entries, [path]: file(content) } });
      },

      openFile: (path) =>
        set((s) => ({
          activePath: path,
          openTabs: s.openTabs.includes(path) ? s.openTabs : [...s.openTabs, path],
        })),

      closeTab: (path) =>
        set((s) => {
          const index = s.openTabs.indexOf(path);
          const openTabs = s.openTabs.filter((p) => p !== path);
          return {
            openTabs,
            activePath:
              s.activePath === path
                ? (openTabs[Math.min(index, openTabs.length - 1)] ?? null)
                : s.activePath,
          };
        }),

      toggleDir: (path) =>
        set((s) => ({
          expanded: s.expanded.includes(path)
            ? s.expanded.filter((p) => p !== path)
            : [...s.expanded, path],
        })),

      expand: (path) =>
        set((s) => (!path || s.expanded.includes(path) ? s : { expanded: [...s.expanded, path] })),

      collapseAll: () => set({ expanded: [] }),
    }),
    { name: "code-editor:workspace", storage: createJSONStorage(() => safeStorage) },
  ),
);

export { join };
