import type { ApiResponse } from "@/types";
import API from "../lib/api";

export type WorkspaceStatus =
  | "STOPPED"
  | "STARTING"
  | "RUNNING"
  | "STOPPING"
  | "ERROR";

export interface Workspace {
  id: string;
  projectId: string;
  userId: string;
  runtime: string;
  status: WorkspaceStatus;
  containerId: string | null;
  previewPort: number | null;
  terminalId: string | null;
  lastActiveAt?: string | null;
  createdAt?: string;
  updatedAt?: string;
}

export interface CreateWorkspacePayload {
  projectId: string;
}

export const getWorkspaces = async (): Promise<Workspace[]> => {
  const response = await API.get<ApiResponse<Workspace[]>>("/workspaces");
  return response.data.data;
};

export const getWorkspaceById = async (
  workspaceId: string,
): Promise<Workspace> => {
  const response = await API.get<ApiResponse<Workspace>>(
    `/workspaces/${workspaceId}`,
  );
  return response.data.data;
};

export const createWorkspace = async (
  payload: CreateWorkspacePayload,
): Promise<Workspace> => {
  const response = await API.post<ApiResponse<Workspace>>(
    "/workspaces",
    payload,
  );
  return response.data.data;
};

export const getWorkspaceStatus = async (workspaceId: string) => {
  const response = await API.get(`/workspaces/${workspaceId}/status`);
  return response.data.data;
};


export const startWorkspace = async (
  workspaceId: string,
): Promise<Workspace> => {
  const response = await API.post<ApiResponse<Workspace>>(
    `/workspaces/${workspaceId}/start`,
    {},
    { timeout: 120_000 },
  );

  return response.data.data;
};


export const stopWorkspace = async (
  workspaceId: string,
): Promise<Workspace> => {
  const response = await API.post<ApiResponse<Workspace>>(
    `/workspaces/${workspaceId}/stop`,
  );
  return response.data.data;
};

export const deleteWorkspace = async (workspaceId: string) => {
  const response = await API.delete(`/workspaces/${workspaceId}`);
  return response.data;
};
