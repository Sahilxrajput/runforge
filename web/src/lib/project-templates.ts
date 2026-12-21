import type { Entries, ProjectTemplate, ProjectType } from "@/types/project";

const file = (content: string): Entries[string] => ({
  type: "file",
  content,
});

const dir = (): Entries[string] => ({
  type: "dir",
});

export const PROJECT_TEMPLATES: Record<ProjectType, ProjectTemplate> = {
  js: {
    name: "JavaScript",
    description: "A simple Node.js JavaScript project",
    entryFile: "src/index.js",
    entries: {
      src: dir(),

      "src/index.js": file(`function main() {
  console.log("Hello from RunForge!");
  console.log("Welcome to JavaScript.");
}

main();
`),

      "package.json": file(`{
  "name": "javascript-project",
  "version": "1.0.0",
  "private": true,
  "type": "module",
  "scripts": {
    "start": "node src/index.js"
  }
}
`),

      ".gitignore": file(`node_modules/
.env
dist/
`),

      "README.md": file(`# JavaScript Project

Created with RunForge.

## Run

\`\`\`bash
node src/index.js
\`\`\`
`),
    },
  },

  py: {
    name: "Python",
    description: "A Python project",
    entryFile: "src/main.py",
    entries: {
      src: dir(),

      "src/main.py": file(`def greet(name: str) -> str:
    return f"Hello, {name}!"

def main():
    print(greet("developer"))
    print("Welcome to RunForge Python!")

if __name__ == "__main__":
    main()
`),

      "requirements.txt": file(`# Add your Python dependencies here
`),

      ".gitignore": file(`__pycache__/
*.pyc
.venv/
.env
`),

      "README.md": file(`# Python Project

Created with RunForge.

## Run

\`\`\`bash
python src/main.py
\`\`\`
`),
    },
  },

  java: {
    name: "Java",
    description: "A Java application",
    entryFile: "src/Main.java",
    entries: {
      src: dir(),

      "src/Main.java": file(`public class Main {
    public static void main(String[] args) {
        System.out.println("Hello from RunForge!");
        System.out.println("Welcome to Java.");
    }
}
`),

      "README.md": file(`# Java Project

Created with RunForge.

## Run

\`\`\`bash
javac src/Main.java
java -cp src Main
\`\`\`
`),
    },
  },

  cpp: {
    name: "C++",
    description: "A C++ application",
    entryFile: "src/main.cpp",
    entries: {
      src: dir(),

      "src/main.cpp": file(`#include <iostream>
#include <string>

using namespace std;

int main() {
    cout << "Hello from RunForge!" << endl;
    cout << "Welcome to C++." << endl;

    return 0;
}
`),

      "README.md": file(`# C++ Project

Created with RunForge.

## Run

\`\`\`bash
g++ src/main.cpp -o app
./app
\`\`\`
`),
    },
  },

  react: {
    name: "React",
    description: "A React + TypeScript application powered by Vite",
    entryFile: "src/App.tsx",
    entries: {
      public: dir(),
      src: dir(),
      "src/components": dir(),

      "src/App.tsx": file(`import { useState } from "react";

function App() {
  const [count, setCount] = useState(0);

  return (
    <main style={{ padding: "2rem", fontFamily: "sans-serif" }}>
      <h1>Welcome to RunForge!</h1>
      <p>Your React application is ready.</p>

      <button onClick={() => setCount((value) => value + 1)}>
        Count: {count}
      </button>
    </main>
  );
}

export default App;
`),

      "src/main.tsx": file(`import React from "react";
import ReactDOM from "react-dom/client";
import App from "./App";
import "./style.css";

ReactDOM.createRoot(
  document.getElementById("root")!
).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
`),

      "src/style.css": file(`* {
  box-sizing: border-box;
}

body {
  margin: 0;
  min-width: 320px;
  min-height: 100vh;
}
`),

      "index.html": file(`<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>RunForge React App</title>
  </head>
  <body>
    <div id="root"></div>
    <script type="module" src="/src/main.tsx"></script>
  </body>
</html>
`),

      "vite.config.ts": file(`import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
});
`),

      "tsconfig.json": file(`{
  "compilerOptions": {
    "target": "ES2020",
    "useDefineForClassFields": true,
    "lib": ["ES2020", "DOM", "DOM.Iterable"],
    "module": "ESNext",
    "skipLibCheck": true,
    "moduleResolution": "Bundler",
    "allowImportingTsExtensions": true,
    "verbatimModuleSyntax": true,
    "moduleDetection": "force",
    "noEmit": true,
    "jsx": "react-jsx",
    "strict": true
  },
  "include": ["src"]
}
`),

      "package.json": file(`{
  "name": "react-project",
  "version": "1.0.0",
  "private": true,
  "type": "module",
  "scripts": {
    "dev": "vite --host 0.0.0.0",
    "build": "vite build",
    "preview": "vite preview"
  },
  "dependencies": {
    "react": "^19.0.0",
    "react-dom": "^19.0.0"
  },
  "devDependencies": {
    "@types/react": "^19.0.0",
    "@types/react-dom": "^19.0.0",
    "@vitejs/plugin-react": "^4.4.0",
    "typescript": "~5.7.0",
    "vite": "^6.0.0"
  }
}
`),

      ".gitignore": file(`node_modules/
dist/
.env
`),

      "README.md": file(`# React Project

Created with RunForge.

## Run

\`\`\`bash
npm install
npm run dev
\`\`\`
`),
    },
  },
};
