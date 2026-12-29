import type { Project, ApiResponse, CreateProjectPayload } from "@/types";
import API from "../lib/api";

export const getProjectById = async (id: string): Promise<Project> => {
  const response = await API.get<ApiResponse<Project>>(`/projects/${id}`);
  return response.data.data;
};

export const getProjects = async () => {
  const response = await API.get<ApiResponse<Project[]>>("/projects");
  return response.data.data;
};

export const createProject = async (payload: CreateProjectPayload) : Promise<Project> => {
  const response = await API.post<ApiResponse<Project>>("/projects", payload);
  return response.data.data;
};

export const deleteProject = async (projectId: string) => {
  const response = await API.delete(`/projects/${projectId}`);
  return response.data;
};
