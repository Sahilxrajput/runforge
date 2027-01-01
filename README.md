# RunForge

RunForge is a browser-based development environment for creating projects, editing code, and running programs inside isolated Docker workspaces. It is designed around a familiar IDE workflow: project templates, a code editor, an integrated terminal, and code execution without requiring users to configure a local runtime.

> **Project status:** Under active development. Features and supported runtimes may change as the platform evolves.

## What RunForge provides

- **Project workspaces:** Create projects from supported templates and keep their files in persistent workspace storage.
- **Browser IDE:** Edit project files in the web interface.
- **Isolated execution:** Run user code inside language-specific Docker containers rather than inside the API server.
- **Integrated terminal:** Connect to a pseudo-terminal (PTY) managed by the Go agent.
- **Workspace lifecycle:** Start, stop, and reconnect to project workspaces.
- **Persistent storage:** Keep project files in Docker volumes when workspace containers stop or are recreated.

## Architecture

```mermaid
flowchart TB
    Browser["Web IDE"]
    API["Backend API<br/>Express + TypeScript"]
    DB[("PostgreSQL<br/>Prisma")]
    Redis[("Redis")]
    Docker["Docker Engine"]
    Agent["Go Agent<br/>inside workspace"]
    Runtime["Language Runtime<br/>Node / Python / Java / C++ / React"]
    Storage[("Persistent workspace volume")]

    Browser <-->|"HTTP + WebSocket"| API
    API --> DB
    API --> Redis
    API -->|"Docker API"| Docker
    Docker --> Runtime
    Runtime --> Agent
    Runtime --- Storage
    API <-->|"Agent WebSocket"| Agent
```

### Main components

| Component | Responsibility |
|---|---|
| `web/` | Browser-based IDE and project interface |
| `server/` | Authentication, project and workspace APIs, Docker orchestration, file operations, and execution coordination |
| `agent/` | Go process running inside each workspace; handles agent communication, file operations, terminal sessions, and execution |
| `runtimes/` | Docker build contexts for the language-specific workspace images |

The backend manages workspace containers through Docker. The Go agent runs inside each workspace and maintains a connection to the backend. Project files are kept in persistent workspace volumes, separate from the short-lived lifecycle of a container.

## Technology stack

| Area | Technologies |
|---|---|
| Frontend | React, TypeScript, Monaco Editor, xterm.js |
| Backend | Node.js, Express, TypeScript |
| Database | PostgreSQL, Prisma 7 |
| Authentication | Better Auth |
| Cache and queues | Redis, BullMQ |
| Container management | Docker, Dockerode |
| Workspace agent | Go, WebSocket, PTY |
| Logging | Pino |

## Project structure

```text
RunForge/
├── web/          # Browser IDE
├── server/       # Express + TypeScript backend
├── agent/        # Go workspace agent
├── runtimes/     # Dockerfiles and runtime image build contexts
└── README.md
```

Each directory has its own README or package-level configuration where applicable. The server README contains backend-specific architecture and development information.

## Supported project templates and runtimes

RunForge is being developed to support these project types:

| Project type | Runtime mapping |
|---|---|
| Node | Node.js |
| JavaScript | Node.js |
| Python | Python |
| Java | Java |
| C++ | C++ |
| React | React development runtime |

A project template provides the initial files for a project. The backend is responsible for creating and persisting those files so that the editor loads the project contents from workspace storage.

Runtime image availability depends on which images have been built locally. A template being listed does not necessarily mean its runtime image is already installed on your machine.

## Local development

### Prerequisites

Install the tools required by the parts of the project you intend to run:

- Node.js and npm
- Go
- Docker Desktop (or a Docker Engine installation)
- PostgreSQL
- Redis

The development environment may run PostgreSQL and Redis in Docker. Use the configuration files and `.env.example` files in the relevant project directories as the source of truth for local settings.

### 1. Clone the repository

```bash
git clone https://github.com/Sahilxrajput/runforge.git
cd Runforge
```

### 2. Configure the backend

```bash
cd server
npm install
```

Create the server environment file using the provided example:

```powershell
Copy-Item .env.example .env
```

Update the values for your local PostgreSQL, Redis, authentication, Docker, and agent configuration. Do not commit `.env` files or secrets.

### 3. Start the backend dependencies

Start the PostgreSQL and Redis services using the Docker Compose configuration available in the repository, if that is how your local environment is configured. Ensure both services are healthy before starting the API.

### 4. Generate the Prisma client and prepare the database

Run the Prisma commands defined by the server's `package.json` and Prisma configuration. Use the project's migration workflow; do not substitute an unrelated SQL migration command.

### 5. Build and run the Go agent

```bash
cd ../agent
go mod download
go test ./...
go build ./cmd/agent
```

The agent is normally built into the runtime image and launched by the workspace entrypoint. A local build is useful for development and testing.

### 6. Build runtime images

Build the runtime images from their corresponding directories under `runtimes/`. Image names must match the names configured by the backend's Docker runtime mapping.

For example, if the Node runtime directory contains its Dockerfile:

```bash
docker build -t runforge-node:latest ./runtimes/node
```

Repeat for the runtime images that are present and configured in your checkout. Do not assume every runtime image is already available locally.

### 7. Start the web application

```bash
cd ../web
npm install
npm run dev
```

Use the actual scripts in `web/package.json` if they differ from the example above.

## Local infrastructure

A typical local RunForge development environment uses these services:

| Service | Purpose |
|---|---|
| PostgreSQL | Persistent application data |
| Redis | Cache and background-job infrastructure |
| MinIO | S3-compatible object storage used by the development environment |
| Workspace containers | Isolated project environments, created and managed by the backend |

Check service health and workspace state with:

```powershell
docker ps -a
```

Stopped workspace containers are not automatically evidence of data loss. Project data should be preserved in the associated persistent volumes. Avoid deleting volumes or running volume-pruning commands unless you have verified that the data is no longer needed.

## Security model

User code is untrusted. Workspace execution must remain isolated from the backend and host:

- Run user programs inside dedicated workspace containers, not in the API process.
- Run containers as a non-root user.
- Apply CPU, memory, process-count, and execution-time limits.
- Do not expose the Docker socket inside workspace containers.
- Authenticate and authorize workspace and agent connections.
- Validate project ownership and file paths on backend operations.
- Keep secrets in environment configuration and out of source control.

Docker containers provide isolation, but they are not a complete security boundary by themselves. Additional runtime hardening is required before exposing the service to untrusted public workloads.

## Development notes

- Keep project files in persistent workspace storage; container replacement should not delete user work.
- Keep the interactive terminal separate from the code execution output interface.
- Treat the backend's runtime mapping and project-template definitions as the source of truth for supported project types.
- Run the relevant Go tests and backend checks after changing the agent protocol or workspace lifecycle.

## Contributing

Contributions, bug reports, and focused improvements are welcome. Before opening a pull request:

1. Keep changes scoped to the component being modified.
2. Run the available tests and build checks.
3. Update documentation when changing APIs, runtime behavior, environment variables, or the agent protocol.
4. Never include credentials, `.env` files, generated secrets, or user workspace data.

## License

No license has been specified yet.
