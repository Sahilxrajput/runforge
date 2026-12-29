import { docker } from "../docker.client.js";
import { isDockerNotFound } from "../docker.helpers.js";

export class DockerImageService {
  async ensureRuntimeImage(image: string): Promise<void> {
    try {
      await docker.getImage(image).inspect();
    } catch (error) {
      if (isDockerNotFound(error)) {
        throw new Error(
          `Runtime image "${image}" was not found. Build it before creating a workspace.`,
        );
      }

      throw error;
    }
  }
}
