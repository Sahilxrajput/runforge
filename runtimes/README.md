# RunForge Runtimes

The `runtimes/` directory contains Docker build configurations for RunForge workspace environments.

RunForge uses a shared base image containing the Go Agent and common workspace configuration. Language-specific images extend this base image by installing the required compiler, interpreter, or runtime.

Each workspace runs in an isolated Docker container. The backend manages its lifecycle, while the Go Agent handles filesystem operations, terminal sessions, and code execution.

## Architecture

```text
                    RunForge Runtimes
                           |
                     runforge-base
                           |
              +------------+------------+
              |            |            |
          Node.js        Python        Java
              |            |            |
       runforge-node  runforge-python  runforge-java
              |
             C++
              |
        runforge-cpp
```

All language images extend `runforge-base:latest`.

## Directory Structure

```text
runtimes/
├── base/
│   ├── Dockerfile
│   └── entrypoint.sh
├── cpp/
│   └── Dockerfile
├── java/
│   └── Dockerfile
├── node/
│   └── Dockerfile
└── python/
    └── Dockerfile
```

## Base Image

The base image provides the common environment shared by all runtime images.

**Base image:** `runforge-base:latest`

### Build process

The base Dockerfile uses a multi-stage build:

1. The Go Agent is compiled using `golang:1.25-alpine`.
2. A minimal `alpine:3.22` image is used for the runtime stage.
3. Common packages such as Bash, CA certificates, and timezone data are installed.
4. A non-root `runner` user is created with UID and GID `10001`.
5. The compiled agent and container entrypoint are copied into the image.

### Common environment

| Setting | Value |
|---|---|
| Base OS | Alpine Linux 3.22 |
| Workspace | `/workspace` |
| Agent executable | `/usr/local/bin/runforge-agent` |
| Entrypoint | `/usr/local/bin/entrypoint.sh` |
| Agent port | `4001` |
| Container user | `10001:10001` |

### Entrypoint

The `entrypoint.sh` script:

- Creates writable temporary directories.
- Prepares the runner's temporary home and package caches.
- Ensures the workspace directory exists.
- Starts the Go Agent as PID 1 using `exec`.

## Language Images

| Image | Base | Installed tools |
|---|---|---|
| `runforge-node:latest` | `runforge-base` | Node.js, npm |
| `runforge-python:latest` | `runforge-base` | Python 3, pip |
| `runforge-java:latest` | `runforge-base` | OpenJDK 21 |
| `runforge-cpp:latest` | `runforge-base` | GCC, C++ development tools |

All language images switch back to the unprivileged `runner` user after installing their dependencies.

### Node.js

- Installs Node.js and npm.
- Sets `NODE_ENV=development`.
- Uses `/tmp/npm-cache` for npm cache storage.

### Python

- Installs Python 3 and pip.
- Enables unbuffered Python output.
- Disables Python bytecode generation.
- Uses `/tmp/pip-cache` for pip cache storage.

### Java

- Installs OpenJDK 21.
- Configures `JAVA_HOME` and the Java executable path.

### C++

- Installs GCC and C++ development tools through Alpine's `build-base` package.

## Building Images

Run these commands from the repository root.

### 1. Build the shared base image

```bash
docker build -f runtimes/base/Dockerfile -t runforge-base:latest .
```

The build context must be the repository root because the Dockerfile copies files from both `agent/` and `runtimes/base/`.

### 2. Build language images

```bash
docker build -f runtimes/base/Dockerfile -t runforge-base:latest .

docker build -f runtimes/node/Dockerfile -t runforge-node:latest .

docker build -f runtimes/python/Dockerfile -t runforge-python:latest .

docker build -f runtimes/java/Dockerfile -t runforge-java:latest.

docker build -f runtimes/cpp/Dockerfile -t runforge-cpp:latest .
```

Build the base image before building the language images.

### 3. Verify images

```bash
docker images runforge-*
```

## Runtime Mapping

| Project type | Runtime image |
|---|---|
| `node` | `runforge-node:latest` |
| `javascript` | `runforge-node:latest` |
| `python` | `runforge-python:latest` |
| `java` | `runforge-java:latest` |
| `cpp` | `runforge-cpp:latest` |
| `react` | React image configuration pending |

React currently has no corresponding Dockerfile in this directory.

## Security

RunForge workspace images follow these security practices:

- User code runs as the non-root `runner` user.
- The workspace is located at `/workspace`.
- The agent runs inside the workspace container.
- Agent credentials are provided through environment variables.
- Package manager caches use writable temporary directories.
- Runtime images inherit the common base environment.

The backend is responsible for applying workspace resource limits and managing container lifecycle.

## Troubleshooting

**Base image not found**

Build `runforge-base:latest` before building language images.

**Agent fails to start**

Inspect container logs and verify the agent executable, entrypoint, and required environment variables.

```bash
docker logs <container-name>
```

**Runtime command not found**

Verify that the required package is installed in the corresponding runtime Dockerfile and rebuild the image.

**Permission denied**

Check workspace ownership and ensure user processes run with the configured `runner` UID and GID.

**Image changes are not reflected**

Rebuild the affected image and recreate the workspace container if necessary.

## Related Documentation

- [RunForge Project](../README.md)
- [Backend](../server/README.md)
- [Agent](../agent/README.md)
- [Web Application](../web/README.md)
