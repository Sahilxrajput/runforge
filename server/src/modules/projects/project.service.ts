import { randomUUID } from "node:crypto";

import { projectRepository } from "./project.repository.js";
import type {
  CreateProjectInput,
  UpdateProjectInput,
} from "./project.schema.js";
import { PROJECT_TEMPLATES } from "./project.templates.js";

export class ProjectService {
  async create(data: CreateProjectInput, ownerId: string) {
    const template = PROJECT_TEMPLATES[data.template];

    if (!template) {
      throw new Error(`Unsupported project template: ${data.template}`);
    }

    const baseSlug = data.name
      .toLowerCase()
      .trim()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "");

    const slug = `${baseSlug}-${randomUUID().slice(0, 8)}`;

    return projectRepository.create({
      data,
      ownerId,
      slug,
      templateFiles: template.files,
    });
  }

  async findAll(ownerId: string) {
    return projectRepository.findAllByOwner(ownerId);
  }

  async findById(projectId: string, ownerId: string) {
    return projectRepository.findByIdAndOwner(projectId, ownerId);
  }

  async update(projectId: string, ownerId: string, data: UpdateProjectInput) {
    return projectRepository.update(projectId, ownerId, data);
  }

  async delete(projectId: string, ownerId: string) {
    return projectRepository.delete(projectId, ownerId);
  }
}

export const projectService = new ProjectService();
