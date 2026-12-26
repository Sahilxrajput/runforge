import os from "node:os";
import path from "node:path";
import { z } from "zod";

const schema = z.object({
  PORT: z.coerce.number().default(5000),

  WORKSPACE_ROOT: z.string().optional(),

  // MinIO
  MINIO_ENDPOINT: z.string().default("127.0.0.1"),
  MINIO_PORT: z.coerce.number().default(9000),
  MINIO_ACCESS_KEY: z.string().min(1),
  MINIO_SECRET_KEY: z.string().min(8),
  MINIO_BUCKET: z.string().default("workspaces"),

  // PostgreSQL
  POSTGRES_USER: z.string().min(1),
  POSTGRES_PASSWORD: z.string().min(8),
  POSTGRES_HOST: z.string().default("127.0.0.1"),
  POSTGRES_PORT: z.coerce.number().default(5432),
  POSTGRES_DB: z.string().min(1),
  DATABASE_URL: z.string().url(),

  // Redis
  REDIS_PORT: z.coerce.number().default(6379),
  REDIS_HOST: z.string().default("127.0.0.1"),
  REDIS_PASSWORD: z.string().optional(),
  REDIS_URL: z.string().url().optional(),

  // Better Auth
  BETTER_AUTH_SECRET: z.string().min(32),
  BETTER_AUTH_URL: z.string().url(),
  FRONTEND_URL: z.string().url(),

  // Docker Agent
  AGENT_PORT: z.coerce.number().default(4001),
  AGENT_BACKEND_WS_URL: z.string().url(),
  AGENT_SHARED_SECRET: z.string().min(32),
});

const parsed = schema.parse(process.env);

export const env = {
  ...parsed,

  WORKSPACE_ROOT: path.resolve(
    parsed.WORKSPACE_ROOT || path.join(os.homedir(), "codeforge/workspaces"),
  ),
};
