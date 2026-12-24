import API from "@/lib/api";
import type {
  FileItem,
  CreateFileInput,
  UpdateFileInput,
  ApiResponse,
} from "@/types";
import axios from "axios";

// Get all files and directories of a project
export const getFiles = async (projectId: string) => {
  const response = await API.get<ApiResponse<FileItem[]>>(
    `/projects/${projectId}/files`,
  );

  return response.data.data;
};

export const createFile = async (
  projectId: string,
  payload: CreateFileInput,
) => {
  try {
    const response = await API.post<ApiResponse<FileItem>>(
      `/projects/${projectId}/files`,
      payload,
    );

    return response.data.data;
  } catch (error) {
    if (axios.isAxiosError(error)) {
      console.error("Create file API failed:", {
        status: error.response?.status,
        response: error.response?.data,
        request: error.config?.data,
        url: error.config?.url,
      });
    }

    throw error;
  }
};

// Update file name, path or content
export const updateFile = async (
  projectId: string,
  fileId: string,
  payload: UpdateFileInput,
) => {
  const response = await API.patch<ApiResponse<FileItem>>(
    `/projects/${projectId}/files/${fileId}`,
    payload,
  );

  return response.data.data;
};

// Delete a file or directory
export const deleteFile = async (projectId: string, fileId: string) => {
  const response = await API.delete(`/projects/${projectId}/files/${fileId}`);

  return response.data;
};
