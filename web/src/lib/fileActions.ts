import { dirname } from "@/lib/paths";
import { useFiles } from "@/stores/files";
import { flushAll, useWorkspace } from "@/stores/workspace";

const find = (path: string) =>
  useFiles.getState().files.find((f) => f.path === path);
const nameOf = (path: string) => path.slice(path.lastIndexOf("/") + 1);

export async function createItem(path: string, isDirectory: boolean) {
  const { projectId, createEntry, removePath } = useWorkspace.getState();
  if (!projectId) return "No project open";

  const error = createEntry(path, isDirectory ? "dir" : "file");
  if (error) return error;

  try {
    await useFiles.getState().addFile(projectId, {
      name: nameOf(path),
      path,
      isDirectory,
      parentId: find(dirname(path))?.id,
      content: isDirectory ? undefined : "",
    });
    return null;
  } catch {
    removePath(path);
    return "Could not create it";
  }
}

export async function renameItem(from: string, to: string) {
  await flushAll();
  const { projectId, movePath } = useWorkspace.getState();
  const item = find(from);
  if (!projectId || !item) return "File not found";

  const error = movePath(from, to);
  if (error || from === to) return error;

  try {
    await useFiles
      .getState()
      .editFile(projectId, item.id, { name: nameOf(to), path: to });
    await useFiles.getState().fetchFiles(projectId);
    return null;
  } catch {
    useWorkspace.getState().movePath(to, from);
    return "Could not rename it";
  }
}

export async function deleteItem(path: string) {
  await flushAll();
  const { projectId } = useWorkspace.getState();
  const item = find(path);
  if (!projectId || !item) return "File not found";

  try {
    await useFiles.getState().removeFile(projectId, item.id);
    useWorkspace.getState().removePath(path);
    await useFiles.getState().fetchFiles(projectId);
    return null;
  } catch {
    return "Could not delete it";
  }
}
