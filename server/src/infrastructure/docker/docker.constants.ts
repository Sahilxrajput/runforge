import type { RuntimeType } from "./docker.types.js";

export const WORKSPACE_PATH = "/workspace";
export const CONTAINER_USER = "10001:10001";
export const LABEL_PREFIX = "com.runforge";

export const RUNTIME_IMAGES: Record<RuntimeType, string> = {
  node: process.env.NODE_RUNTIME_IMAGE ?? "runforge-node:latest",
  python: process.env.PYTHON_RUNTIME_IMAGE ?? "runforge-python:latest",
  java: process.env.JAVA_RUNTIME_IMAGE ?? "runforge-java:latest",
  cpp: process.env.CPP_RUNTIME_IMAGE ?? "runforge-cpp:latest",
  react: process.env.REACT_RUNTIME_IMAGE ?? "runforge-react:latest",
};

export const CONTAINER_LIMITS = {
  memory: 512 * 1024 * 1024,
  memorySwap: 512 * 1024 * 1024,
  nanoCpus: 1_000_000_000,
  pidsLimit: 128,
  shmSize: 64 * 1024 * 1024,
} as const;
