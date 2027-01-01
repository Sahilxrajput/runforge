# RunForge Agent

The RunForge Agent is a lightweight Go application that runs inside each workspace container. It acts as the communication layer between the RunForge backend and the isolated workspace environment.

The agent connects to the backend over WebSocket and handles workspace operations such as file management, terminal sessions, and code execution.

## Responsibilities

The agent is responsible for:

- Establishing and maintaining a WebSocket connection with the RunForge backend.
- Authenticating using the configured agent credentials.
- Handling workspace file operations with path-safe filesystem access.
- Managing interactive terminal sessions using Linux PTYs.
- Executing user-submitted code using the selected runtime.
- Streaming execution output and reporting completion or errors.
- Handling execution input and cancellation.
- Synchronizing workspace file information through manifest operations.

## Architecture

```text
                 RunForge Backend
                        |
                   WebSocket
                        |
                 RunForge Agent
                        |
          +-------------+-------------+
          |             |             |
      Filesystem     Terminal     Execution
          |             |             |
          +-------------+-------------+
                        |
                 /workspace
                        |
                Workspace Files
```

The agent runs inside the workspace container and operates on its mounted workspace directory.

## Package Structure

```text
agent/
├── cmd/
│   └── agent/
│       └── main.go
├── internal/
│   ├── app/
│   ├── config/
│   ├── execution/
│   ├── filesystem/
│   ├── security/
│   ├── terminal/
│   └── transport/
├── go.mod
└── README.md
```

### Package Responsibilities

| Package | Responsibility |
|---|---|
| `cmd/agent` | Application entry point and OS signal handling. |
| `internal/app` | Application startup and dependency lifecycle. |
| `internal/config` | Environment variable loading and configuration validation. |
| `internal/security` | Agent authentication and security-related functionality. |
| `internal/filesystem` | Workspace-rooted filesystem operations, path validation, and manifest synchronization. |
| `internal/terminal` | Interactive Linux PTY terminal session management. |
| `internal/execution` | Execution lifecycle, runtime command selection, output streaming, stdin handling, and cancellation. |
| `internal/transport` | WebSocket connection, protocol definitions, message dispatch, and domain handlers. |

## Communication

The agent communicates with the RunForge backend through a WebSocket connection.

The transport layer is responsible for:

- Establishing the connection with the backend.
- Handling incoming and outgoing protocol messages.
- Dispatching messages to the appropriate internal handlers.
- Managing communication related to workspace operations.
- Reporting operation results and execution events.

The backend uses this communication channel to coordinate operations inside workspace containers.

## Workspace Environment

The agent operates inside the workspace container.

| Configuration | Value |
|---|---|
| Workspace directory | `/workspace` |
| Agent executable | `/usr/local/bin/runforge-agent` |
| Agent port | `4001` |
| Container user | `10001:10001` |

The workspace directory contains project files and serves as the working directory for terminal commands and code execution.

Filesystem operations are restricted to the configured workspace root to prevent access outside the project environment.

## Environment Variables

The agent reads its configuration from environment variables.

| Variable | Required | Description |
|---|---|---|
| `WORKSPACE_ID` | Yes | Unique identifier of the workspace. |
| `BACKEND_WS_URL` | Yes | Backend WebSocket connection URL. |
| `AGENT_TOKEN` | Yes | Credential used for agent authentication. |
| `RUNTIME` | Yes | Runtime associated with the workspace. |
| `PROJECT_ID` | No | Associated project identifier. |

The filesystem and execution workspace is currently `/workspace`.

Credentials should be provided at container startup and must not be committed to source control or baked into Docker image layers.

## Runtime Support

The agent selects execution commands according to the workspace runtime.

| Runtime | Language | Typical execution tools |
|---|---|---|
| `node` | JavaScript / Node.js | Node.js, npm |
| `python` | Python | Python 3, pip |
| `java` | Java | OpenJDK 21 |
| `cpp` | C++ | GCC / G++ |

The required compilers and interpreters are provided by the corresponding RunForge runtime Docker images.

## Development

### Requirements

- Go 1.25 or newer.
- Git.
- Linux environment for PTY terminal functionality.
- Docker for testing the agent inside workspace containers.

### Install dependencies

From the `agent/` directory:

```bash
go mod download
```

### Format source code

```bash
gofmt -w ./cmd ./internal
```

### Run tests

```bash
go test ./...
```

### Run static analysis

```bash
go vet ./...
```

### Build the agent

```bash
go build ./cmd/agent
```

For a Linux production binary:

```bash
CGO_ENABLED=0 GOOS=linux go build \
  -trimpath \
  -ldflags="-s -w" \
  -o runforge-agent \
  ./cmd/agent
```

## Platform Requirements

- The terminal package uses Linux PTY functionality.
- Non-Linux builds provide an unsupported-platform terminal implementation.
- The filesystem package uses Go's `os.Root` API for workspace-rooted filesystem access.
- The Go toolchain must support `os.Root`.

The production agent is compiled for Linux and packaged into the shared RunForge base Docker image.

## Docker Integration

The agent is compiled during the base Docker image build using a multi-stage Docker build.

The resulting binary is copied into the runtime image:

```text
/usr/local/bin/runforge-agent
```

The container entrypoint prepares writable temporary directories and starts the agent as the main container process.

Language-specific runtime images inherit the agent from `runforge-base:latest`.

## Troubleshooting

**Agent fails to connect**

- Verify `BACKEND_WS_URL`.
- Check that the backend is running and reachable from the workspace container.
- Verify `AGENT_TOKEN` and workspace configuration.

**Agent exits during startup**

- Inspect container logs.
- Check required environment variables.
- Verify the entrypoint and agent binary permissions.

**Terminal sessions are unavailable**

- Confirm that the workspace is running on Linux.
- Check PTY support and terminal initialization.

**File operations fail**

- Verify that `/workspace` exists and is writable by the runner user.
- Check requested file paths and workspace permissions.

**Code execution fails**

- Verify that the runtime matches the workspace configuration.
- Confirm that the corresponding compiler or interpreter is installed in the runtime image.

## Related Documentation

- [RunForge Project](../README.md)
- [Backend](../server/README.md)
- [Runtimes](../runtimes/README.md)
- [Web Application](../web/README.md)
