export function getLanguageFromFileName(name: string): string {
  const extension = name.split(".").pop()?.toLowerCase();

  const languages: Record<string, string> = {
    js: "javascript",
    jsx: "javascript",
    ts: "typescript",
    tsx: "typescript",
    py: "python",
    java: "java",
    cpp: "cpp",
    c: "c",
    h: "c",
    hpp: "cpp",
    html: "html",
    css: "css",
    json: "json",
    md: "markdown",
    txt: "plaintext",
    go: "go",
    rs: "rust",
    sql: "sql",
    sh: "shell",
  };

  return languages[extension ?? ""] ?? "plaintext";
}
