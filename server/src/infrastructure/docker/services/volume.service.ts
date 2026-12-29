import { docker } from "../docker.client.js";
import { LABEL_PREFIX } from "../docker.constants.js";
import { getVolumeName, isDockerNotFound } from "../docker.helpers.js";

export class DockerVolumeService {
  async ensureWorkspaceVolume(workspaceId: string): Promise<string> {
    const volumeName = getVolumeName(workspaceId);

    try {
      await docker.getVolume(volumeName).inspect();
    } catch (error) {
      if (!isDockerNotFound(error)) throw error;

      try {
        await docker.createVolume({
          Name: volumeName,
          Labels: {
            [`${LABEL_PREFIX}.managed`]: "true",
            [`${LABEL_PREFIX}.workspace-id`]: workspaceId,
          },
        });
      } catch (createError) {
        // A concurrent request may have created the volume first.
        try {
          await docker.getVolume(volumeName).inspect();
        } catch {
          throw createError;
        }
      }
    }

    return volumeName;
  }

  async removeWorkspaceVolume(workspaceId: string): Promise<void> {
    const volumeName = getVolumeName(workspaceId);

    try {
      await docker.getVolume(volumeName).remove({ force: false });
    } catch (error) {
      if (!isDockerNotFound(error)) throw error;
    }
  }
}
