export interface ProjectResponse {
  success: boolean;
  message: string;
  data: Project[];
}

export interface CreateProjectPayload {
  name: string;
  template: string;
  visibility: "PRIVATE" | "PUBLIC";
  description?: string;
}

export const templates = [
  { id: "react", name: "React", entry: "App.jsx" },
  { id: "cpp", name: "C++", entry: "main.cpp" },
  { id: "java", name: "Java", entry: "Main.java" },
  { id: "python", name: "Python", entry: "main.py" },
  { id: "javascript", name: "JavaScript", entry: "index.js" },
];

export type Template = (typeof templates)[number];

export interface Project {
  id: string;
  name: string;
  template: Template["id"];
  visibility: "PRIVATE" | "PUBLIC";
  description?: string;
  ownerId: string;
  createdAt: string;
  updatedAt: string;
}

export type ProjectTemplate = {
  name: string;
  description: string;
  entryFile: string;
  entries: Entries;
};


export type Entry = { type: "dir" } | { type: "file"; content: string };
export type Entries = Record<string, Entry>;
export type ProjectType = Template["id"];
