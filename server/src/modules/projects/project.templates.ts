export interface TemplateFile {
  path: string;
  content: string;
  language: string;
  isDirectory?: boolean;
}

export interface ProjectTemplate {
  entryFile: string;
  files: TemplateFile[];
}

export type ProjectTemplateId =
  | "node"
  | "react"
  | "python"
  | "java"
  | "javascript"
  | "cpp";


export const PROJECT_TEMPLATES: Record<string, ProjectTemplate> = {
  node: {
    entryFile: "src/index.js",
    files: [
      {
        path: "src",
        content: "",
        language: "",
        isDirectory: true,
      },
      {
        path: "src/index.js",
        language: "javascript",
        content: `const http = require("http");

const server = http.createServer((req, res) => {
  res.writeHead(200, { "Content-Type": "text/plain" });
  res.end("Hello from RunForge!");
});

server.listen(3000, () => {
  console.log("Server running on port 3000");
});`,
      },
      {
        path: "package.json",
        language: "json",
        content: JSON.stringify(
          {
            name: "runforge-node-app",
            version: "1.0.0",
            main: "src/index.js",
            scripts: {
              start: "node src/index.js",
              dev: "node --watch src/index.js",
            },
          },
          null,
          2,
        ),
      },
      {
        path: ".gitignore",
        language: "plaintext",
        content: "node_modules\n.env\n",
      },
    ],
  },

  javascript: {
    entryFile: "src/index.js",
    files: [
      {
        path: "src",
        content: "",
        language: "",
        isDirectory: true,
      },
      {
        path: "src/index.js",
        language: "javascript",
        content: `console.log("Hello, World!");

function greet(name) {
  return \`Hello, \${name}!\`;
}

console.log(greet("RunForge"));`,
      },
      {
        path: "package.json",
        language: "json",
        content: JSON.stringify(
          {
            name: "runforge-javascript",
            version: "1.0.0",
            scripts: {
              start: "node src/index.js",
            },
          },
          null,
          2,
        ),
      },
    ],
  },

  python: {
    entryFile: "src/main.py",
    files: [
      {
        path: "src",
        content: "",
        language: "",
        isDirectory: true,
      },
      {
        path: "src/main.py",
        language: "python",
        content: `def main():
    print("Hello from RunForge!")

if __name__ == "__main__":
    main()
`,
      },
      {
        path: "requirements.txt",
        language: "plaintext",
        content: "",
      },
    ],
  },

  java: {
    entryFile: "src/Main.java",
    files: [
      {
        path: "src",
        content: "",
        language: "",
        isDirectory: true,
      },
      {
        path: "src/Main.java",
        language: "java",
        content: `public class Main {
    public static void main(String[] args) {
        System.out.println("Hello from RunForge!");
    }
}`,
      },
    ],
  },

  cpp: {
    entryFile: "src/main.cpp",
    files: [
      {
        path: "src",
        content: "",
        language: "",
        isDirectory: true,
      },
      {
        path: "src/main.cpp",
        language: "cpp",
        content: `#include <iostream>
using namespace std;

int main() {
    cout << "Hello from RunForge!" << endl;
    return 0;
}`,
      },
    ],
  },

  react: {
    entryFile: "src/main.tsx",
    files: [
      {
        path: "src",
        content: "",
        language: "",
        isDirectory: true,
      },
      {
        path: "src/App.tsx",
        language: "typescript",
        content: `export default function App() {
  return (
    <main>
      <h1>Hello from RunForge!</h1>
    </main>
  );
}`,
      },
      {
        path: "src/main.tsx",
        language: "typescript",
        content: `import React from "react";
import ReactDOM from "react-dom/client";
import App from "./App";
import "./index.css";

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);`,
      },
      {
        path: "src/index.css",
        language: "css",
        content: `body {
  margin: 0;
  font-family: Arial, sans-serif;
}`,
      },
      {
        path: "index.html",
        language: "html",
        content: `<!DOCTYPE html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>RunForge App</title>
  </head>
  <body>
    <div id="root"></div>
    <script type="module" src="/src/main.tsx"></script>
  </body>
</html>`,
      },
      {
        path: "package.json",
        language: "json",
        content: JSON.stringify(
          {
            name: "runforge-react-app",
            version: "1.0.0",
            type: "module",
            scripts: {
              dev: "vite --host 0.0.0.0",
              build: "tsc -b && vite build",
            },
            dependencies: {
              "@vitejs/plugin-react": "latest",
              vite: "latest",
              typescript: "latest",
              react: "latest",
              "react-dom": "latest",
            },
            devDependencies: {},
          },
          null,
          2,
        ),
      },
    ],
  },
};
