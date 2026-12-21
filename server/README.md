# CodePlatform Server

Backend for an online code platform (a Replit-style IDE). Users create projects, edit files, and run code in an isolated sandbox through a live terminal in the browser.

- **Server** (`server/`): TypeScript + Fastify. Handles login, projects, files, sandbox lifecycle, and the terminal WebSocket.
- **Agent** (`agent/`): Go program that runs inside every sandbox. Opens the pseudo terminal (PTY) and handles file operations.
- **Runtimes** (`runtimes/`): Docker images for each language.

> Status: in development. Routes and commands marked *planned* are not built yet.

---

## Table of contents

1. [Architecture](#architecture)
2. [How a terminal session works](#how-a-terminal-session-works)
3. [Tech stack](#tech-stack)
4. [Folder structure](#folder-structure)
5. [Code layers](#code-layers)
6. [Where data is stored](#where-data-is-stored)
7. [API routes](#api-routes)
8. [Security rules](#security-rules)
9. [Getting started](#getting-started)
10. [Environment variables](#environment-variables)
11. [Backups](#backups)
12. [Build order](#build-order)

---

## Architecture

```mermaid
flowchart TB
    Browser["Browser<br/>React + Monaco + xterm.js"]
    Caddy["Caddy<br/>HTTPS proxy, *.run.yourdomain.com"]

    subgraph Server["Server (TypeScript + Fastify)"]
        Auth["Auth<br/>login + JWT"]
        Projects["Projects API"]
        Files["Files<br/>tree, read, save"]
        WM["Workspace Manager"]
        TG["Terminal Gateway"]
        PP["Preview Proxy"]
        RL["Rate limiter + quota"]
    end

    PG[("PostgreSQL<br/>users, projects")]
    RD[("Redis<br/>sessions, limits")]
    Disk[("Disk<br/>/data/workspaces")]

    subgraph Worker["Worker: Docker + gVisor"]
        Box["Safe Box (one per project)<br/>Go Agent + PTY + user program"]
    end

    Browser -->|"HTTPS + WebSocket"| Caddy
    Caddy --> Server
    Server --> PG
    Server --> RD
    WM -->|"Docker API (start/stop)"| Box
    TG <-->|"WebSocket (terminal)"| Box
    PP -->|"HTTP to box port"| Box
    Files -->|"read and write files"| Disk
    Disk -.->|"mounted at /workspace"| Box

    classDef client fill:#a5d8ff,stroke:#4a9eed,color:#000
    classDef store fill:#c3fae8,stroke:#06b6d4,color:#000
    classDef sandbox fill:#b2f2bb,stroke:#22c55e,color:#000
    class Browser client
    class PG,RD,Disk store
    class Box sandbox
```

### Components

| Component | Job |
|---|---|
| **Auth** | Login and a token (JWT) that proves who the user is. |
| **Projects API** | Create, list, rename, and delete projects. Stores records in PostgreSQL. |
| **Files** | Reads the folder tree, opens and saves files. Always checks paths. |
| **Workspace Manager** | Starts and stops Safe Boxes through the Docker API. Stops idle ones. |
| **Terminal Gateway** | Connects the browser WebSocket to the Agent inside the right Safe Box. |
| **Preview Proxy** | Sends `<project-id>.run.yourdomain.com` to the web app running in a box. |
| **Rate limiter + quota** | Stops one user from using too much CPU, memory, or disk. |
| **Safe Box** | A locked container where user code runs. The Server never runs user code itself. |
| **Agent (Go)** | Runs inside each Safe Box. Opens the PTY, streams output, handles files. |

---

## How a terminal session works

1. The user logs in and opens a project.
2. The browser asks the Server to start the project (`POST /projects/:id/start`).
3. The Workspace Manager checks that the user owns the project, then starts a Safe Box with the project folder mounted at `/workspace`.
4. The browser opens a WebSocket to `/projects/:id/terminal`.
5. The Terminal Gateway connects that socket to the Agent in the Safe Box.
6. Every key the user types travels through the WebSocket to the PTY. Output from the program travels back the same way, live.
7. When the user is idle, the Workspace Manager stops the Safe Box. The project folder stays on disk.

A **PTY (pseudo terminal)** is a fake keyboard and screen that the operating system gives to a program, so Ctrl+C, colors, and input prompts work like a real terminal.

---

## Tech stack

| Layer | Technology |
|---|---|
| Frontend | TypeScript, React, Monaco, xterm.js |
| Server | TypeScript, Node.js, Fastify, `ws` (WebSockets), `dockerode` |
| Agent | Go, `creack/pty`, `gorilla/websocket` |
| Database | PostgreSQL (accounts, projects) |
| Cache | Redis (sessions, rate limits, running-box state) |
| Isolation | Docker with gVisor (`runsc`) |
| Proxy | Caddy (HTTPS and wildcard routing) |
| Backups | `tar` + cron, later `rclone` to Backblaze B2 or Cloudflare R2 |

---

## Folder structure

```
codeForge/
│
├── server/                              # Express + TypeScript API
│   ├── src/
│   │   ├── index.ts                     # Entry point, starts HTTP server
│   │   ├── app.ts                       # Express app, middleware and routes
│   │   │
│   │   ├── config/                      # Application configuration
│   │   │   ├── env.ts                   # Environment variables and validation
│   │   │   ├── database.ts              # PostgreSQL connection pool
│   │   │   ├── redis.ts                 # Redis connection
│   │   │   ├── docker.ts                # Dockerode client initialization
│   │   │   └── logger.ts                # Pino logger configuration
│   │   │
│   │   ├── generated/                   
│   │   │   └── prisma/                  # Generated Prisma Client
│   │   │       ├──  schema.prisma       
│   │   │       └── migrations       
│   │   │
│   │   ├── middleware/                  # Express middleware
│   │   │   ├── auth.middleware.ts       # JWT authentication
│   │   │   ├── error.middleware.ts      # Global error handler
│   │   │   ├── rate-limit.middleware.ts # Request rate limiting
│   │   │   ├── validate.middleware.ts   # Request validation
│   │   │   └── not-found.middleware.ts  # 404 handler
│   │   │
│   │   ├── modules/                     # Feature-based modules
│   │   │   │
│   │   │   ├── auth/
│   │   │   │   ├── auth.routes.ts       # Register, login, logout
│   │   │   │   ├── auth.controller.ts   # HTTP request handling
│   │   │   │   ├── auth.service.ts      # Password and JWT logic
│   │   │   │   ├── auth.repository.ts   # User database queries
│   │   │   │   └── auth.schema.ts       # Zod validation schemas
│   │   │   │
│   │   │   ├── users/
│   │   │   │   ├── users.routes.ts      # User profile endpoints
│   │   │   │   ├── users.controller.ts  # Request handling
│   │   │   │   ├── users.service.ts     # User business logic
│   │   │   │   └── users.repository.ts  # User database queries
│   │   │   │
│   │   │   ├── projects/
│   │   │   │   ├── projects.routes.ts   # GET/POST/DELETE projects
│   │   │   │   ├── projects.controller.ts
│   │   │   │   ├── projects.service.ts  # Ownership, quota and rules
│   │   │   │   ├── projects.repository.ts
│   │   │   │   └── projects.schema.ts
│   │   │   │
│   │   │   ├── files/
│   │   │   │   ├── files.routes.ts      # Read, write, list files
│   │   │   │   ├── files.controller.ts
│   │   │   │   ├── files.service.ts     # Safe file operations
│   │   │   │   └── files.schema.ts
│   │   │   │
│   │   │   ├── workspaces/
│   │   │   │   ├── workspace.routes.ts  # Start, stop, restart workspace
│   │   │   │   ├── workspace.controller.ts
│   │   │   │   ├── workspace.service.ts # Workspace business logic
│   │   │   │   ├── workspace.manager.ts # Container lifecycle management
│   │   │   │   ├── workspace.repository.ts
│   │   │   │   ├── workspace.schema.ts
│   │   │   │   └── idle-reaper.ts       # Stops inactive containers
│   │   │   │
│   │   │   ├── terminal/
│   │   │   │   ├── terminal.gateway.ts  # Browser <-> Agent WebSocket
│   │   │   │   ├── terminal.service.ts  # Terminal session management
│   │   │   │   └── terminal.schema.ts
│   │   │   │
│   │   │   ├── preview/
│   │   │   │   ├── preview.routes.ts    # Preview management endpoints
│   │   │   │   ├── preview.service.ts   # Preview lifecycle
│   │   │   │   └── preview.proxy.ts     # Routes traffic to containers
│   │   │   │
│   │   │   └── templates/
│   │   │       ├── templates.routes.ts  # Available project templates
│   │   │       ├── templates.service.ts
│   │   │       └── templates.schema.ts
│   │   │
│   │   ├── services/                    # Infrastructure services
│   │   │   ├── docker.service.ts        # Docker operations
│   │   │   ├── container.service.ts     # Container creation and cleanup
│   │   │   ├── github.service.ts        # GitHub integration
│   │   │   └── storage.service.ts       # Workspace storage management
│   │   │
│   │   ├── websocket/                   # WebSocket infrastructure
│   │   │   ├── websocket.server.ts      # WebSocket server initialization
│   │   │   ├── websocket.auth.ts        # WebSocket authentication
│   │   │   └── websocket.manager.ts     # Connection/session management
│   │   │
│   │   ├── jobs/                        # Background job definitions
│   │   │   ├── backup.job.ts            # Nightly project backups
│   │   │   ├── archive-idle.job.ts      # Archive inactive projects
│   │   │   └── cleanup.job.ts           # Remove expired resources
│   │   │
│   │   ├── workers/                     # Background job processors
│   │   │   ├── index.ts                 # Worker process entry point
│   │   │   ├── backup.worker.ts
│   │   │   ├── archive.worker.ts
│   │   │   └── cleanup.worker.ts
│   │   │
│   │   ├── queues/                      # BullMQ queues
│   │   │   ├── connection.ts            # Redis/BullMQ connection
│   │   │   ├── backup.queue.ts
│   │   │   ├── archive.queue.ts
│   │   │   └── cleanup.queue.ts
│   │   │
│   │   ├── db/
│   │   │   ├── migrations/              # Numbered SQL migrations
│   │   │   │   ├── 001_users.sql
│   │   │   │   ├── 002_projects.sql
│   │   │   │   ├── 003_workspaces.sql
│   │   │   │   └── 004_sessions.sql
│   │   │   └── seeds/                   # Initial database data
│   │   │
│   │   ├── lib/                         # Shared utilities
│   │   │   ├── paths.ts                 # safeJoin, workspace paths
│   │   │   ├── errors.ts                # Custom application errors
│   │   │   ├── crypto.ts                # Token and crypto utilities
│   │   │   ├── constants.ts             # Application constants
│   │   │   └── async-handler.ts         # Async Express handler wrapper
│   │   │
│   │   └── types/                       # Shared backend types
│   │       ├── express.d.ts             # Express Request augmentation
│   │       ├── auth.types.ts
│   │       ├── project.types.ts
│   │       └── workspace.types.ts
│   │
│   ├── tests/
│   │   ├── unit/
│   │   ├── integration/
│   │   └── e2e/
│   │
│   ├── .env.example
│   ├── Dockerfile
│   ├── package.json
│   └── tsconfig.json
│
│
├── agent/                               # Go Agent inside every Safe Box
│   ├── cmd/
│   │   └── agent/
│   │       └── main.go                  # Agent entry point
│   │
│   ├── internal/
│   │   ├── ws/
│   │   │   ├── client.go                # Connects to backend gateway
│   │   │   ├── handler.go               # WebSocket message handling
│   │   │   └── protocol.go              # Message definitions
│   │   │
│   │   ├── pty/
│   │   │   ├── terminal.go              # PTY creation and management
│   │   │   └── resize.go                # Terminal resizing
│   │   │
│   │   ├── files/
│   │   │   ├── reader.go                # Read files
│   │   │   ├── writer.go                # Write files
│   │   │   └── tree.go                  # Generate file tree
│   │   │
│   │   ├── executor/
│   │   │   ├── executor.go              # Execute commands
│   │   │   └── process.go               # Process lifecycle management
│   │   │
│   │   ├── config/
│   │   │   └── config.go                # Agent configuration
│   │   │
│   │   └── security/
│   │       ├── auth.go                  # Agent authentication
│   │       └── limits.go                # Resource and command limits
│   │
│   ├── pkg/
│   │   └── protocol/                    # Shared message protocol
│   │
│   ├── go.mod
│   └── go.sum
│
│
├── runtimes/                            # Safe Box Docker images
│   ├── base/
│   │   ├── Dockerfile                   # Common base image
│   │   └── entrypoint.sh
│   │
│   ├── node/
│   │   └── Dockerfile                   # Node.js runtime
│   │
│   ├── python/
│   │   └── Dockerfile                   # Python runtime
│   │
│   ├── java/
│   │   └── Dockerfile                   # Java runtime
│   │
│   └── react/
│       └── Dockerfile                   # React development runtime
│
│
├── frontend/                            # Browser IDE
│   ├── src/
│   │   ├── components/
│   │   ├── features/
│   │   │   ├── editor/
│   │   │   ├── terminal/
│   │   │   ├── explorer/
│   │   │   └── preview/
│   │   ├── hooks/
│   │   ├── services/
│   │   ├── stores/
│   │   └── types/
│   ├── package.json
│   └── tsconfig.json
│
│
├── deploy/                              # Infrastructure and deployment
│   ├── docker-compose.yml
│   ├── Caddyfile                        # HTTPS and wildcard routing
│   ├── nginx/                           # Optional alternative proxy config
│   ├── scripts/
│   │   ├── backup.sh
│   │   ├── restore.sh
│   │   └── setup.sh
│   └── monitoring/
│       └── prometheus.yml
│
│
├── shared/                              # Shared contracts and schemas
│   ├── protocol/
│   │   └── websocket.messages.ts
│   └── types/
│
├── docs/                                # Architecture and documentation
│   ├── architecture.md
│   ├── api.md
│   ├── websocket-protocol.md
│   ├── agent.md
│   └── security.md
│
├── .env.example
├── .gitignore
└── README.md
```

User project files are **not** stored in this repository. They live in `WORKSPACES_DIR` (default `/data/workspaces/`).

---

## Code layers

Every module in `server/src/modules/` uses the same three layers:

| Layer | File | Rule |
|---|---|---|
| Routes | `*.routes.ts` | Handles HTTP or WebSocket only. Validates input, then calls the service. |
| Service | `*.service.ts` | Holds the rules, such as "only the owner can open this project". |
| Repository | `*.repository.ts` | The only place that talks to PostgreSQL. |

This keeps files small and lets you test the rules without a real database.

---

## Where data is stored

| Data | Location |
|---|---|
| Project files and folders | Disk: `/data/workspaces/<userId>/<projectId>/` |
| Users, projects, quotas | PostgreSQL |
| Sessions, rate-limit counters, running boxes | Redis |
| Backups | A second disk or machine, later cloud storage |

- The **filesystem is the source of truth** for the file tree. The database does not store file contents or the tree, only project records (owner, name, folder path).
- Folder paths are built from **IDs**, never from names a user types.
- Docker mounts only one project folder into a Safe Box, never the whole workspaces directory.
- Files created in the terminal (`mkdir`, `touch`) appear in the file tree automatically, because the tree is read from disk.
- When a user logs out, nothing is deleted. The folder stays and is read again at the next login.

---

## API routes

*Planned. All routes except login and register require a valid token.*

| Route | Purpose |
|---|---|
| `POST /auth/register` | Create an account |
| `POST /auth/login` | Log in and receive a token |
| `GET /projects` | List the user's projects |
| `POST /projects` | Create a project |
| `POST /projects/:id/start` | Start the Safe Box for a project |
| `POST /projects/:id/stop` | Stop it |
| `GET /projects/:id/files` | Get the file tree (nested JSON) |
| `GET /projects/:id/files/content?path=` | Read one file |
| `PUT /projects/:id/files/content?path=` | Save one file |
| `WS /projects/:id/terminal` | Live terminal connection |

Example file-tree response:

```json
[
  { "name": "src", "path": "src", "type": "dir", "children": [
      { "name": "main.py", "path": "src/main.py", "type": "file" }
  ]},
  { "name": "README.md", "path": "README.md", "type": "file" }
]
```

---

## Security rules

User code is untrusted. These rules are not optional.

**Access control**
- Before every project action, check that the logged-in user owns the project. Without this, a user could open another user's files or terminal by changing an ID in the URL.
- Check every file path with `safeJoin` so paths like `../../other_user/secret.txt` are rejected.
- Skip symbolic links when reading the file tree.

**Sandbox**
- Run Safe Boxes under gVisor (`runsc`). Plain Docker alone is not a strong enough boundary for untrusted code.
- Set limits for CPU, memory, number of processes (stops fork bombs), disk, and run time.
- Run as a non-root user, with a read-only root filesystem and no privileged mode.
- Turn off outbound network access by default, or use an allowlist. Always block the cloud metadata address `169.254.169.254`.
- Keep worker machines on a separate network from the database.

**Server**
- Access to the Docker socket is very powerful. A hacked Server with Docker access can control the host. Keep the Server small, keep it updated, and never expose the Docker socket to Safe Boxes.
- Never commit `.env` files or real secrets.
- Set a size limit per project and per user.

---

## Getting started

**Requirements:** Node.js 20+, Go 1.22+, Docker, PostgreSQL, Redis.

```bash
# 1. Install dependencies
cd server
npm install

# 2. Create your settings file
cp ../.env.example ../.env       # then edit the values

# 3. Start PostgreSQL and Redis (example using Docker Compose)
docker compose -f ../deploy/docker-compose.yml up -d postgres redis

# 4. Create the database tables
npm run migrate                  # planned script

# 5. Start the server in development mode
npm run dev                      # planned script
```

Build the Agent and a language image:

```bash
cd agent
go build -o ../runtimes/base/agent ./cmd/agent

cd ../runtimes/python
docker build -t codeplatform/python .
```

The scripts `migrate`, `dev`, `build`, and `start` are expected in `server/package.json`. Add them as you build each part.

---

## Environment variables

Copy `.env.example` to `.env`. Example values:

```env
PORT=3000
DATABASE_URL=postgres://user:password@localhost:5432/codeplatform
REDIS_URL=redis://localhost:6379
JWT_SECRET=change-this-to-a-long-random-string

WORKSPACES_DIR=/data/workspaces
BACKUP_DIR=/backup/workspaces
PREVIEW_DOMAIN=run.yourdomain.com

DOCKER_SOCKET=/var/run/docker.sock
MAX_PROJECT_SIZE_MB=500
IDLE_STOP_MINUTES=15
```

---

## Backups

Backups protect user work if a disk fails. Start simple:

```bash
#!/bin/bash
SRC=/data/workspaces
DEST=/backup/workspaces        # second disk, USB drive, or a mounted folder
DATE=$(date +%F)

mkdir -p "$DEST"
tar --exclude='node_modules' --exclude='.git' --exclude='__pycache__' \
    -czf "$DEST/workspaces-$DATE.tar.gz" -C "$SRC" .

# keep only the 7 newest backups
ls -1t "$DEST"/workspaces-*.tar.gz | tail -n +8 | xargs -r rm --
```

Run it every night at 3 AM with cron:

```
0 3 * * * /opt/backup.sh
```

A backup on the same disk as the originals does not protect against disk failure. Keep a copy elsewhere. Later, add free cloud storage (Backblaze B2 or Cloudflare R2) with `rclone`, and archive long-idle projects to object storage when the disk starts to fill.

---

## Build order

Test after each step.

1. `config`, `db`, and migrations
2. `auth`
3. `projects`
4. `files`, with the safe path check
5. `workspaces`, starting containers with Docker's built-in terminal option
6. `terminal` gateway (WebSockets)
7. Go `agent` and `runtimes`, once the first version works
8. `preview` proxy for web apps
9. Hardening: gVisor, quotas, rate limits
10. Backups, then archive jobs

---

## License

Add your license here.
