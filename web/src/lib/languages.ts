const BY_EXTENSION: Record<string, [id: string, label: string]> = {
  py: ["python", "Python"],
  js: ["javascript", "JavaScript"],
  jsx: ["javascript", "JavaScript React"],
  ts: ["typescript", "TypeScript"],
  tsx: ["typescript", "TypeScript React"],
  json: ["json", "JSON"],
  html: ["html", "HTML"],
  css: ["css", "CSS"],
  md: ["markdown", "Markdown"],
  sh: ["shell", "Shell"],
  yml: ["yaml", "YAML"],
  yaml: ["yaml", "YAML"],
  sql: ["sql", "SQL"],
  go: ["go", "Go"],
  rs: ["rust", "Rust"],
  java: ["java", "Java"],
  c: ["c", "C"],
  cpp: ["cpp", "C++"],
};

export function languageFor(path: string) {
  const name = path.slice(path.lastIndexOf("/") + 1).toLowerCase();
  if (name === "dockerfile") return { id: "dockerfile", label: "Dockerfile" };
  const [id, label] = BY_EXTENSION[name.split(".").pop() ?? ""] ?? ["plaintext", "Plain Text"];
  return { id, label };
}
