import type { CreateWorkspaceContainerOptions } from "./docker.types.js";
export type { RuntimeType, CreateWorkspaceContainerOptions, ContainerResult } from "./docker.types.js";
import { DockerContainerService } from "./services/container.service.js";
import { DockerImageService } from "./services/image.service.js";
import { DockerVolumeService } from "./services/volume.service.js";

/** Stable public facade used by the rest of the backend. */
class DockerService {
  private readonly volumes = new DockerVolumeService();
  private readonly images = new DockerImageService();
  private readonly containers = new DockerContainerService(
    this.volumes,
    this.images,
  );

  createWorkspaceContainer(options: CreateWorkspaceContainerOptions) {
    return this.containers.createWorkspaceContainer(options);
  }

  getWorkspaceContainer(workspaceId: string) {
    return this.containers.getWorkspaceContainer(workspaceId);
  }

  startContainer(containerId: string) {
    return this.containers.startContainer(containerId);
  }

  stopContainer(containerId: string, timeoutSeconds = 10) {
    return this.containers.stopContainer(containerId, timeoutSeconds);
  }

  restartContainer(containerId: string, timeoutSeconds = 10) {
    return this.containers.restartContainer(containerId, timeoutSeconds);
  }

  removeContainer(containerId: string) {
    return this.containers.removeContainer(containerId);
  }

  removeWorkspaceVolume(workspaceId: string) {
    return this.volumes.removeWorkspaceVolume(workspaceId);
  }

  inspectContainer(containerId: string) {
    return this.containers.inspectContainer(containerId);
  }

  getContainerLogs(containerId: string, tail = 100) {
    return this.containers.getContainerLogs(containerId, tail);
  }

  ping() {
    return this.containers.ping();
  }

  async replaceWorkspaceContainer(options: CreateWorkspaceContainerOptions) {
    const existing = await this.getWorkspaceContainer(options.workspaceId);

    if (existing) {
      if (existing.State.Running) await this.stopContainer(existing.Id);
      await this.removeContainer(existing.Id);
    }

    return this.createWorkspaceContainer(options);
  }
}

export const dockerService = new DockerService();
