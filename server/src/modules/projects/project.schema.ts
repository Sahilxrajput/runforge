
import { z } from "zod";

export const createProjectSchema = z.object({
    name: z.string().trim().min(1).max(80),
    description: z.string().max(2000).optional(),
    template: z
        .enum(["node", "react", "python", "java", "javascript", "cpp"])
        .default("node"),
    visibility: z.enum(["PRIVATE", "PUBLIC"]).default("PRIVATE"),
});

export const updateProjectSchema = z.object({
    name: z.string().trim().min(1).max(80).optional(),
    description: z.string().max(2000).nullable().optional(),
    visibility: z.enum(["PRIVATE", "PUBLIC"]).optional(),
});

export type CreateProjectInput = z.infer<
    typeof createProjectSchema
>;

export type UpdateProjectInput = z.infer<
    typeof updateProjectSchema
>;
