export interface FileItem {
  id: string;
  projectId: string;
  name: string;
  path: string;
  content: string | null;
  language: string | null;
  isDirectory: boolean;
  parentId: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface CreateFileInput {
  name: string;
  path: string;
  content?: string;
  language?: string;
  isDirectory?: boolean;
  parentId?: string;
}

export interface UpdateFileInput {
  name?: string;
  path?: string;
  content?: string;
  language?: string | null;
}

export interface FileIdInput {
  projectId: string;
  fileId: string;
}
