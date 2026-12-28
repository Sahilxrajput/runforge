FROM runforge-base:latest

USER root

# Install GCC and C++ development tools.
RUN apk add --no-cache build-base

WORKDIR /workspace

# Execute user code as runner.
USER 10001:10001
