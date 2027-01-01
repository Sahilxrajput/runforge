# RunForge Web

The RunForge web application is the browser-based IDE for the RunForge platform. It provides the user interface for managing projects, editing files, working with project templates, using the integrated terminal, and viewing code execution output.

The web app communicates with the RunForge server for authentication, project and workspace operations, file access, terminal sessions, and execution events.

> **Status:** Under active development. Some screens and workflows may change as backend and runtime support evolve.

## Features

- **Project management:** Browse and open projects from the web interface.
- **Project templates:** Start projects using the templates exposed by the backend.
- **Code editor:** Edit project files with Monaco Editor.
- **File explorer:** Browse the project directory and open files.
- **Integrated terminal:** Use an interactive terminal connected to the project's workspace.
- **Code execution:** Run supported project entry files and view execution output and status.
- **Workspace lifecycle:** Start and reconnect to a project workspace through the backend.
- **Responsive workbench:** Organize the editor, explorer, terminal, and output panels.

## Technology stack

| Area | Technology |
|---|---|
| Framework | Next.js |
| Language | TypeScript |
| UI | React |
| Styling | Tailwind CSS |
| Code editor | Monaco Editor |
| Terminal | xterm.js |
| State management | Zustand |
| API communication | Shared API client and backend endpoints |
| Real-time communication | Socket.IO / WebSocket integrations |
| Data fetching | TanStack Query, where used |

## Project structure

The application is organized around the Next.js application routes and reusable UI/features.

```text
web/
├── app/
│   ├── editor/
│   │   └── [projectId]/
│   ├── ...
├── components/
├── features/
├── hooks/
├── lib/
├── stores/
├── types/
├── public/
├── package.json
└── README.md
```

The exact directory structure may evolve. Use the current source tree as the definitive reference for component and feature locations.

## Requirements

- Node.js (use the version supported by the project's package configuration)
- npm
- A running RunForge server
- Required local infrastructure and workspace runtime images for end-to-end workspace functionality

## Getting started

### 1. Install dependencies

From the repository root:

```bash
cd web
npm install
```

### 2. Configure environment variables

Create a local environment file if the project provides an example:

```powershell
Copy-Item .env.example .env.local
```

Set the backend API URL and any other values required by the web application's environment validation and API client.

Do not commit `.env.local` or credentials. Check the existing environment example and source configuration for the exact variable names; they are the source of truth.

### 3. Start the development server

```bash
npm run dev
```

Open the local URL printed by Next.js in the terminal. The default Next.js development URL is:

```text
http://localhost:3000
```

### 4. Run the application checks

Use the scripts available in `package.json`. Common commands, when configured, include:

```bash
npm run lint
npm run build
```

If a type-check script is provided, run that as well:

```bash
npm run type-check
```

Do not assume a script exists unless it is listed in `package.json`.

## Main application areas

### Projects

The project interface lets users browse and open their RunForge projects. Project creation and template selection are backed by the server so project files are persisted with the workspace rather than existing only in browser state.

### Editor

The editor workbench uses Monaco Editor to display and edit project files. File contents are loaded from the backend and saved through the server's file APIs.

### Explorer

The file explorer displays the project's directory structure and supports working with files and folders through the backend. The server remains responsible for validating file paths and enforcing project access.

### Terminal

The terminal uses xterm.js to render an interactive shell. Terminal input and output are transported through the real-time connection to the Go agent running inside the workspace container.

### Execution output

Code execution is presented separately from the interactive terminal. The execution interface displays output and lifecycle information returned by the backend. Running code should not require switching the terminal into a non-interactive output view.

### Workspace state

The web application requests workspace lifecycle operations from the backend. The backend owns Docker container orchestration and agent registration; the web app displays the resulting workspace state.

## Backend integration

The web application depends on the RunForge server for platform functionality.

Typical responsibilities are divided as follows:

| Operation | Owner |
|---|---|
| Authentication and user identity | Server |
| Project creation and metadata | Server |
| Template definitions and initial project files | Server |
| File reads and writes | Server and workspace agent |
| Workspace start and stop | Server and Docker |
| Interactive terminal | Server, agent, and PTY |
| Code execution | Server and agent |
| Editor and panel presentation | Web application |

Configure the web app to use the correct local server URL. If the backend uses a separate real-time endpoint, ensure the corresponding client configuration matches it.

## Development guidelines

- Keep API and real-time communication logic in the appropriate client/service layer rather than scattering endpoint details through UI components.
- Treat backend responses as the source of truth for project files, templates, and workspace state.
- Avoid maintaining duplicate client-only project templates when the backend owns template creation.
- Keep terminal interaction separate from managed execution output.
- Handle loading, empty, error, reconnecting, and stopped-workspace states explicitly.
- Clean up event listeners and socket subscriptions when components unmount or change workspace.
- Keep environment variables and secrets out of source control.

## Troubleshooting

### The web app cannot reach the backend

Check the configured API URL, confirm the backend is running, and verify that browser requests are not blocked by CORS or an incorrect local origin.

### The editor shows no project files

Confirm that the project exists, the workspace/file API request succeeds, and the backend can access the project's persistent workspace storage.

### The terminal does not connect

Check that the workspace is running, the agent has registered with the backend, and the real-time endpoint is reachable from the browser. Inspect both server and agent logs.

### Code execution output is missing

Check the execution request and the corresponding real-time event subscription. Confirm that the web app is listening for the output, completion, and error events for the correct execution.

### A project runtime cannot start

The web app does not build or start Docker runtime images itself. Check the server's runtime mapping and confirm that the required image exists on the Docker host.

## Related documentation

- [RunForge root README](../README.md)
- [RunForge server README](../server/README.md)

## License

No license has been specified yet.
