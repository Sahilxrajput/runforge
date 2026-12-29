import type Docker from "dockerode";

export type RuntimeType = "node" | "python" | "java" | "cpp" | "react";

export interface CreateWorkspaceContainerOptions {
  workspaceId: string;
  projectId: string;
  userId: string;
  runtime: RuntimeType;
}

export interface ContainerResult {
  containerId: string;
  containerName: string;
}

export type WorkspaceContainerInfo = Docker.ContainerInspectInfo;
