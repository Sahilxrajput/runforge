import { z } from "zod";

const safePath = z
  .string()
  .trim()
  .min(1, "Path cannot be empty")
  .max(1000, "Path is too long")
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

const safeName = safePath.refine(
  (name) => name.length <= 255 && !name.includes("/"),
  "Invalid file name",
);

export const createFileSchema = z
  .object({
    name: safeName,
    path: safePath,
    content: z.string().max(2_000_000).optional(),
    language: z.string().max(50).optional(),
    isDirectory: z.boolean().default(false),
    parentId: z.string().optional(),
  })
  .superRefine((data, ctx) => {
    if (!data.isDirectory && !data.language?.trim()) {
      ctx.addIssue({
        code: "custom",
        path: ["language"],
        message: "Language is required for files",
      });
    }

    if (data.isDirectory && data.content !== undefined) {
      ctx.addIssue({
        code: "custom",
        path: ["content"],
        message: "Directories cannot have content",
      });
    }

    if (data.isDirectory && data.language !== undefined) {
      ctx.addIssue({
        code: "custom",
        path: ["language"],
        message: "Directories cannot have a language",
      });
    }
  });

export const updateFileSchema = z.object({
  name: safeName.optional(),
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
