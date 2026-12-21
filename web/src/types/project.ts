export type ProjectType = "js" | "py" | "java" | "cpp" | "react";

export type Entry = { type: "file"; content: string } | { type: "dir" };
export type Entries = Record<string, Entry>;

export type ProjectTemplate = {
  name: string;
  description: string;
  entryFile: string;
  entries: Entries;
};
