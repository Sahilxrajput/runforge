// Bundle Monaco with the app instead of loading it from a CDN.
import { loader } from "@monaco-editor/react";
import * as monaco from "monaco-editor";

// Turbopack bundles each worker from these `new URL(...)` calls, so they must stay written out in full.
self.MonacoEnvironment = {
  getWorker(_id: string, label: string) {
    if (label === "json")
      return new Worker(new URL("monaco-editor/language/json/json.worker.js", import.meta.url), { type: "module" });
    if (["css", "scss", "less"].includes(label))
      return new Worker(new URL("monaco-editor/language/css/css.worker.js", import.meta.url), { type: "module" });
    if (["html", "handlebars", "razor"].includes(label))
      return new Worker(new URL("monaco-editor/language/html/html.worker.js", import.meta.url), { type: "module" });
    if (["typescript", "javascript"].includes(label))
      return new Worker(new URL("monaco-editor/language/typescript/ts.worker.js", import.meta.url), { type: "module" });
    return new Worker(new URL("monaco-editor/editor/editor.worker.js", import.meta.url), { type: "module" });
  },
};

monaco.editor.defineTheme("minimal-dark", {
  base: "vs-dark",
  inherit: true,
  rules: [
    { token: "keyword", foreground: "c792ea" },
    { token: "string", foreground: "a5d68a" },
    { token: "number", foreground: "f7a46b" },
    { token: "comment", foreground: "6b7385", fontStyle: "italic" },
    { token: "type", foreground: "ffd479" },
    { token: "delimiter", foreground: "89a0b8" },
    { token: "tag", foreground: "f07178" },
  ],
  colors: {
    "editor.background": "#16181d",
    "editor.lineHighlightBackground": "#1d2027",
    "editorLineNumber.foreground": "#4a515e",
    "editorLineNumber.activeForeground": "#c3c8d1",
    "editorGutter.background": "#16181d",
    "editorWidget.background": "#1c1f26",
  },
});

loader.config({ monaco });

export { monaco };
