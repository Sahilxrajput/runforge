
# Build stage: compile the Go Agent.
FROM golang:1.25-alpine AS agent-builder

WORKDIR /build

RUN apk add --no-cache git

COPY agent/ ./agent/

WORKDIR /build/agent

RUN go mod download

RUN CGO_ENABLED=0 GOOS=linux \
    go build \
    -trimpath \
    -ldflags="-s -w" \
    -o /out/runforge-agent \
    ./cmd/agent


# Runtime stage: minimal base for all language images.
FROM alpine:3.22

LABEL maintainer="RunForge"
LABEL com.runforge.managed="true"

RUN apk add --no-cache \
    ca-certificates \
    tzdata \
    bash

# Create an unprivileged user.
RUN addgroup -S -g 10001 runner \
    && adduser -S -D -H \
       -u 10001 \
       -G runner \
       -s /sbin/nologin \
       runner

# Prepare workspace and temporary home.
RUN mkdir -p /workspace /home/runner \
    && chown -R 10001:10001 /workspace /home/runner \
    && chmod 755 /workspace \
    && chmod 755 /home/runner

# Copy the compiled Go Agent.
COPY --from=agent-builder /out/runforge-agent /usr/local/bin/runforge-agent

# Copy the container entrypoint.
COPY runtimes/base/entrypoint.sh /usr/local/bin/entrypoint.sh

RUN chmod 755 /usr/local/bin/runforge-agent \
    && chmod 755 /usr/local/bin/entrypoint.sh

ENV HOME=/tmp/runner-home
ENV WORKSPACE_PATH=/workspace
ENV AGENT_PORT=4001

# Package manager caches should use writable temporary storage.
ENV npm_config_cache=/tmp/npm-cache
ENV PIP_CACHE_DIR=/tmp/pip-cache

WORKDIR /workspace

USER 10001:10001

EXPOSE 4001

ENTRYPOINT ["/usr/local/bin/entrypoint.sh"]
