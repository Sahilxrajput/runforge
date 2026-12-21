import { z } from "zod";

const safePath = z
  .string()
  .trim()
  .min(1)
  .max(1000)
  .refine(
    (path) =>
      !path.startsWith("/") &&
      !path.startsWith("\\") &&
      !path.includes("\\") &&
      !path.includes("\0") &&
      !path.split("/").some((part) => part === "." || part === "..") &&
      /^[a-zA-Z0-9._@+-]+(?:\/[a-zA-Z0-9._@+-]+)*$/.test(path),
    "Invalid file path",
  );

export const createFileSchema = z.object({
  name: z.string().trim().min(1).max(255),
  path: safePath,
  content: z.string().max(2_000_000).optional(),
  language: z.string().max(50).optional(),
  isDirectory: z.boolean().default(false),
  parentId: z.string().optional(),
});

export const updateFileSchema = z.object({
  name: z.string().trim().min(1).max(255).optional(),
  path: safePath.optional(),
  content: z.string().max(2_000_000).optional(),
  language: z.string().max(50).nullable().optional(),
});

export const fileIdSchema = z.object({
  projectId: z.string().min(1),
  fileId: z.string().min(1),
});

export type CreateFileInput = z.infer<typeof createFileSchema>;
export type UpdateFileInput = z.infer<typeof updateFileSchema>;
export type FileIdInput = z.infer<typeof fileIdSchema>;