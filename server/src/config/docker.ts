import Docker from "dockerode";

const socketPath =
    process.env.DOCKER_SOCKET ??
    (process.platform === "win32"
        ? "//./pipe/docker_engine"
        : "/var/run/docker.sock");

export const docker = new Docker({
    socketPath,
});

export async function checkDockerConnection(): Promise<void> {
    try {
        await docker.ping();
        const info = await docker.info();

        console.log(
            `[Docker] Connected to Docker Engine ${info.ServerVersion}`
        );
    } catch (error) {
        console.error("[Docker] Failed to connect to Docker daemon:", error);
        throw new Error(
            "Docker daemon is unavailable. Make sure Docker is running."
        );
    }
}
