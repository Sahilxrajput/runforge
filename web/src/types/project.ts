export type BackendTemplate =
  | "node"
  | "react"
  | "python"
  | "java"
  | "javascript"
  | "cpp";

export interface Project {
  id: string;
  name: string;
  template: BackendTemplate;
  entryFile: string;
  visibility: "PRIVATE" | "PUBLIC";
  description?: string;
  ownerId: string;
  createdAt: string;
  updatedAt: string;
}

export interface CreateProjectPayload {
  name: string;
  template: BackendTemplate;
  visibility: "PRIVATE" | "PUBLIC";
  description?: string;
}

export type ProjectType =
  | "node"
  | "javascript"
  | "python"
  | "java"
  | "cpp"
  | "react";

export type Entry = { type: "dir" } | { type: "file"; content: string };

export type Entries = Record<string, Entry>;
