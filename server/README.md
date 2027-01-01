# RunForge Server

The RunForge server is the backend API and orchestration layer for the browser-based development environment. It manages authentication, projects, workspace lifecycle, file operations, code execution, and communication with the Go agent running inside each Docker workspace.

> **Status:** Active development. Refer to the current source code and `package.json` for implemented routes, scripts, and configuration. This document describes the current architecture and avoids treating planned features as implemented.

## Responsibilities

- Authenticate users and protect application resources.
- Create and manage projects and their template files.
- Persist project and workspace metadata in PostgreSQL through Prisma.
- Create, start, stop, and inspect Docker workspace containers.
- Preserve project files in persistent workspace volumes.
- Coordinate file operations and code execution through the workspace agent.
- Maintain the backend-to-agent WebSocket connection.
- Expose APIs consumed by the `web/` application.

## Architecture

```mermaid
flowchart TB
    Web["RunForge Web IDE"]
    App["Express application"]
    Auth["Better Auth"]
    Modules["Feature modules<br/>Projects / Files / Workspaces / Executions"]
    Infra["Infrastructure services<br/>Docker / Database / Redis / Logging"]
    PG[("PostgreSQL")]
    Redis[("Redis")]
    Docker["Docker Engine"]
    Workspace["Workspace container"]
    Agent["Go Agent"]
    Volume[("Persistent workspace volume")]

    Web <-->|"HTTP + WebSocket"| App
    App --> Auth
    App --> Modules
    Modules --> Infra
    Infra --> PG
    Infra --> Redis
    Infra -->|"Docker API"| Docker
    Docker --> Workspace
    Workspace --> Agent
    Workspace --- Volume
    App <-->|"Agent WebSocket"| Agent
```

### Request and workspace flow

1. The user signs in through the authentication system.
2. The web application sends an authenticated request to the server.
3. The server validates the request and checks project ownership where required.
4. For workspace operations, the server uses Docker to create or start the project's container and attach its persistent volume.
5. The Go agent inside the container connects to the backend agent WebSocket endpoint and registers the workspace.
6. File operations, terminal traffic, and execution requests are routed through the appropriate backend services and agent handlers.
7. When a workspace stops, its container can be restarted later while the persistent project volume remains available.

## Technology stack

| Area | Technology |
|---|---|
| Runtime | Node.js |
| Language | TypeScript |
| HTTP framework | Express |
| ORM and database client | Prisma 7 with `@prisma/adapter-pg` |
| Database | PostgreSQL |
| Authentication | Better Auth |
| Cache and job infrastructure | Redis, BullMQ |
| Container API | Dockerode |
| Logging | Pino |
| Agent transport | WebSocket |
| Validation | Zod |

## Source layout

The server uses feature modules for application behavior and infrastructure services for external systems. The exact file list can evolve; use the repository tree as the definitive inventory.

```text
server/
├── src/
│   ├── app.ts
│   ├── index.ts
│   ├── config/
│   ├── generated/
│   │   └── prisma/
│   ├── infrastructure/
│   │   └── docker/
│   ├── lib/
│   ├── middleware/
│   ├── modules/
│   │   ├── auth/
│   │   ├── executions/
│   │   ├── files/
│   │   ├── projects/
│   │   ├── templates/
│   │   └── workspaces/
│   ├── types/
│   └── ...
├── prisma/
├── .env.example
├── package.json
└── tsconfig.json
```

### Architectural responsibilities

| Area | Responsibility |
|---|---|
| `app.ts` | Creates and configures the Express application. |
| `index.ts` | Server entry point and startup. |
| `config/` | Validated environment and infrastructure configuration. |
| `middleware/` | Request authentication, validation, error handling, and other cross-cutting HTTP behavior. |
| `modules/` | Feature-level routes, controllers, services, repositories, and schemas. |
| `infrastructure/` | Integrations with systems such as Docker. |
| `lib/` | Shared helpers, constants, and application utilities. |
| `types/` | Shared backend TypeScript types. |
| `generated/prisma/` | Generated Prisma Client output. Do not edit generated client files manually. |

## Feature modules

### Authentication

Authentication is provided through Better Auth. Protected application operations must use the configured authentication integration and derive the acting user from the authenticated request rather than trusting a user ID supplied by the client.

### Projects and templates

The project module manages project records and ownership. The templates module defines the supported project types and their initial files.

Project creation should persist template files through the backend/workspace storage flow. The editor should load the saved project files rather than relying on a second, client-only copy of template contents.

Current project types and runtime mapping:

| Project type | Runtime |
|---|---|
| `node` | Node |
| `javascript` | Node |
| `python` | Python |
| `java` | Java |
| `cpp` | C++ |
| `react` | React |

### Files

The files module coordinates project file operations. File paths must be resolved within the relevant project workspace and validated to prevent traversal outside the project root.

Project files are stored in persistent workspace storage, not in the generated Prisma Client directory or in the server source tree.

### Workspaces

The workspace module manages the lifecycle of Docker containers associated with projects. A workspace can be stopped and later started again without deleting its project data.

The backend's runtime configuration maps project types to the corresponding Docker image. Workspace containers use persistent volumes so that recreating a container does not inherently recreate or erase the project.

### Executions

The execution module coordinates running a project's entry file inside its workspace. Execution lifecycle and output are reported to the web application. Interactive terminal sessions are a separate capability and should not be conflated with one-shot or managed code execution.

### Agent communication

The server exposes the agent WebSocket endpoint used by Go agents inside workspace containers. The agent authenticates with the configured shared secret, registers its workspace, and exchanges messages for supported operations.

The agent is responsible for workspace-side operations. The API server should not execute arbitrary user programs directly on the host.

## Workspace and agent lifecycle

```mermaid
sequenceDiagram
    participant UI as Web IDE
    participant API as RunForge Server
    participant Docker
    participant Agent as Go Agent

    UI->>API: Request workspace start
    API->>API: Check project ownership and runtime
    API->>Docker: Create or start workspace container
    Docker-->>Agent: Start container entrypoint
    Agent->>API: Connect and authenticate over WebSocket
    API-->>Agent: Register workspace connection
    API-->>UI: Workspace ready
    UI->>API: File / terminal / execution request
    API->>Agent: Forward supported operation
    Agent-->>API: Result or output events
    API-->>UI: Return result or stream events
```

The workspace lifecycle is distinct from the project data lifecycle:

- **Container:** Runtime process and isolated environment. It can be stopped and recreated.
- **Volume:** Persistent project data. It must not be deleted as part of ordinary container cleanup.
- **Agent connection:** A live connection associated with a running workspace. It must be re-established after a container restart.

## Local development

### Prerequisites

- Node.js and npm
- Docker Desktop / Docker Engine
- PostgreSQL
- Redis

The Go toolchain is also useful when developing or testing the agent, although the agent normally runs inside a workspace image.

### Install dependencies

From the repository root:

```powershell
cd server
npm install
```

### Configure environment

Create the local environment file:

```powershell
Copy-Item .env.example .env
```

Fill in the required values from `.env.example` and the configuration validation in the source. In particular, configure the database, Redis, authentication, Docker, and agent connection settings.

Do not commit `.env` or real credentials.

### Start dependencies

Start the PostgreSQL and Redis services using the repository's local Docker setup. If your local development environment also uses MinIO, start that service as well.

Verify service status:

```powershell
docker ps -a
```

### Prisma

Use the Prisma scripts and configuration defined by the current server package. Prisma 7 uses the project's configured PostgreSQL adapter and generated client output.

Do not manually edit generated client files. After schema changes, run the repository's configured generation and migration workflow.

### Start the server

Use the scripts defined in `server/package.json`. For example, if the development script is named `dev`:

```powershell
npm run dev
```

The server's configured port and agent WebSocket URL should be taken from the local environment configuration rather than assumed from this document.

## Runtime images

Workspace containers are created from language-specific images. The backend runtime mapping must agree with the tags used to build those images.

The current image naming convention is:

| Runtime | Image |
|---|---|
| Node | `runforge-node:latest` |
| Python | `runforge-python:latest` |
| Java | `runforge-java:latest` |
| C++ | `runforge-cpp:latest` |
| React | `runforge-react:latest` |

Build an image from its runtime directory when that directory and Dockerfile are available. Example:

```powershell
docker build -t runforge-node:latest ./runtimes/node
```

Repeat for the other configured runtimes. A runtime mapping in the server does not by itself guarantee that its image has been built on the local Docker host.

## Data and persistence

| Data | Storage |
|---|---|
| Users, projects, and application metadata | PostgreSQL |
| Cache and queue state | Redis |
| Project files | Persistent workspace volume |
| Runtime processes | Workspace container |
| Object data used by local infrastructure | MinIO, where configured |

The project volume is the important persistence boundary. Stopping or removing a workspace container should not delete its volume unless the user explicitly deletes the project or an authorized cleanup operation intentionally removes its data.

Avoid `docker volume prune` and `docker system prune --volumes` during normal development unless you have checked which data will be removed.

## Security considerations

User-submitted code is untrusted. Keep the following controls in place and strengthen them before public deployment:

- Authenticate API and agent connections.
- Check project ownership before project, file, workspace, and execution operations.
- Validate and normalize file paths so requests cannot escape the project root.
- Run workspace processes as a non-root user.
- Apply CPU, memory, PID, and execution-time limits.
- Avoid privileged containers and never mount the Docker socket into a workspace.
- Keep the agent shared secret outside source control.
- Restrict workspace network access according to the product's security requirements.
- Keep the backend and its infrastructure dependencies patched.

Docker is useful isolation, but it is not equivalent to a hardened multi-tenant sandbox. Do not expose arbitrary untrusted workloads publicly without additional isolation and host-level security review.

## Troubleshooting

### Workspace container exits

Inspect the container logs:

```powershell
docker logs <container-name>
```

Inspect its state and exit details:

```powershell
docker inspect <container-name>
```

An exit code alone is not enough to identify the cause. Check the entrypoint output, agent startup, environment configuration, and backend agent connection logs.

### Agent does not register

Check that:

- The agent WebSocket URL is reachable from the workspace container.
- The shared secret matches on the server and agent.
- The agent process starts successfully.
- The server accepts the agent protocol version and workspace registration.
- The workspace container can reach the backend on the configured network.

### Project files appear missing

Check that the expected persistent volume is attached to the workspace container and mounted at the expected workspace path. Do not delete or prune volumes while investigating.

### Runtime image is missing

Check local images:

```powershell
docker images
```

Build the missing image using its runtime Dockerfile and the tag expected by the backend.

## Development checks

For agent changes, run the Go test suite from the `agent/` directory:

```powershell
go test ./...
```

For server changes, use the lint, type-check, test, and build scripts that are actually present in `server/package.json`.

Changes to the agent protocol, workspace lifecycle, runtime mappings, template files, or environment configuration should be reflected in the relevant documentation.

## License

No license has been specified yet.
