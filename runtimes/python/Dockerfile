FROM runforge-base:latest

USER root

# Install Python 3 and pip.
RUN apk add --no-cache python3 py3-pip

ENV PYTHONUNBUFFERED=1
ENV PYTHONDONTWRITEBYTECODE=1
ENV PIP_CACHE_DIR=/tmp/pip-cache

WORKDIR /workspace

# Never execute user code as root.
USER 10001:10001
