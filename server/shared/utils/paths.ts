import fs from 'node:fs/promises';
import path from 'node:path';
import { env } from '../../config/env.js';
import { AppError } from '../errors/app-error.js';

export const workspacePath = (projectId: string) => path.join(env.WORKSPACE_ROOT, projectId);

/** Resolves a user path inside a project, rejecting traversal and symlinks. */
export async function safeJoin(projectId: string, filePath: string) {
  const base = workspacePath(projectId);
  const full = path.resolve(base, filePath);
  if (!full.startsWith(base + path.sep)) throw new AppError(400, 'Invalid path');

  let current = base;
  for (const part of ['', ...path.relative(base, full).split(path.sep)]) {
    current = path.join(current, part);
    const stat = await fs.lstat(current).catch(() => null);
    if (stat?.isSymbolicLink()) throw new AppError(400, 'Symlinks are not allowed');
  }

  const key = `${projectId}/${path.relative(base, full).split(path.sep).join('/')}`;
  return { full, key };
}
