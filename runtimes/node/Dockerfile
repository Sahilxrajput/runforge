
FROM runforge-base:latest

# Install Node.js and npm.
USER root

RUN apk add --no-cache nodejs npm

# Node.js configuration.
ENV NODE_ENV=development
ENV npm_config_cache=/tmp/npm-cache

WORKDIR /workspace

# Never execute user code as root.
USER 10001:10001
