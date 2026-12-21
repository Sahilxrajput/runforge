export const templates = [
  { id: "react", name: "React", entry: "App.jsx" },
  { id: "cpp", name: "C++", entry: "main.cpp" },
  { id: "java", name: "Java", entry: "Main.java" },
  { id: "python", name: "Python", entry: "main.py" },
  { id: "javascript", name: "JavaScript", entry: "index.js" },
] as const;

export type Template = (typeof templates)[number];

export interface Project {
  id: string;
  name: string;
  template: Template["id"];
  updatedAt: string;
}

// Replace these two functions with calls to your backend.
export async function getProjects(): Promise<Project[]> {
  return [
    { id: "1", name: "portfolio-site", template: "react", updatedAt: "2 hours ago" },
    { id: "2", name: "graph-algorithms", template: "cpp", updatedAt: "Yesterday" },
    { id: "3", name: "expense-tracker", template: "python", updatedAt: "Last week" },
  ];
}

export async function createProject(
  name: string,
  template: Template["id"],
): Promise<string> {
  // Create the project and its starter files, then return its id.
  return encodeURIComponent(`${template}-${name}`);
}