# RunForge Agent

The Go agent runs inside a workspace container and communicates with the RunForge backend over WebSocket.

## Package layout

- `cmd/agent`: process entry point and OS signal handling.
- `internal/app`: application startup and dependency lifecycle.
- `internal/config`: environment loading and configuration validation.
- `internal/security`: agent HTTP authentication.
- `internal/filesystem`: workspace-rooted, path-safe filesystem operations and manifest sync.
- `internal/terminal`: Linux PTY terminal sessions; non-Linux builds expose an unsupported-platform implementation.
- `internal/execution`: code execution lifecycle, command selection, stream handling, and cancellation.
- `internal/transport`: WebSocket connection, protocol definitions, message dispatch, and domain handlers.

## Required environment

- `WORKSPACE_ID`
- `BACKEND_WS_URL`
- `AGENT_TOKEN`
- `RUNTIME`
- `PROJECT_ID` (optional)

The filesystem and execution workspace is currently `/workspace`.

## Development checks

Run with Go 1.25 or newer:

```bash
gofmt -w ./cmd ./internal
go test ./...
go vet ./...
go build ./cmd/agent
```

The terminal package requires Linux and PTY support. The filesystem package uses `os.Root`, so the Go toolchain must support that API.
