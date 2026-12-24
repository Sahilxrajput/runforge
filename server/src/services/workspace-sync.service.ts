import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";

const ROOT = path.resolve(
  process.env.WORKSPACE_ROOT || path.join(os.homedir(), "codeforge/workspaces"),
);

async function resolve(projectId: string, filePath: string) {
  let current = path.join(ROOT, projectId);
  for (const part of ["", ...filePath.split("/")]) {
    current = path.join(current, part);
    const stat = await fs.lstat(current).catch(() => null);
    if (stat?.isSymbolicLink()) throw new Error("INVALID_PATH");
  }
  return current;
}

export const workspaceSync = {
  async write(
    projectId: string,
    file: { path: string; content: string | null; isDirectory: boolean },
  ) {
    const full = await resolve(projectId, file.path);
    if (file.isDirectory) {
      await fs.mkdir(full, { recursive: true });
      return;
    }
    await fs.mkdir(path.dirname(full), { recursive: true });
    await fs.writeFile(full, file.content ?? "");
  },

  async move(projectId: string, from: string, to: string) {
    const source = await resolve(projectId, from);
    const target = await resolve(projectId, to);
    await fs.mkdir(path.dirname(target), { recursive: true });
    await fs.rename(source, target);
  },

  async remove(projectId: string, filePath: string) {
    await fs.rm(await resolve(projectId, filePath), {
      recursive: true,
      force: true,
    });
  },
};
