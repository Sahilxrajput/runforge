#!/bin/sh

set -eu

# Create writable temporary directories.
mkdir -p \
    /tmp/runner-home \
    /tmp/npm-cache \
    /tmp/pip-cache

# Ensure the workspace exists.
mkdir -p "${WORKSPACE_PATH:-/workspace}"

# Start the Go Agent as PID 1.
exec /usr/local/bin/runforge-agent
