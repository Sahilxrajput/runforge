export function getWorkspaceName(workspaceId: string): string {
  const safeId = workspaceId.replace(/[^a-zA-Z0-9_.-]/g, "-");
  return `runforge-workspace-${safeId}`;
}

export function getVolumeName(workspaceId: string): string {
  const safeId = workspaceId.replace(/[^a-zA-Z0-9_.-]/g, "-");
  return `runforge-volume-${safeId}`;
}

export function isDockerNotFound(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "statusCode" in error &&
    error.statusCode === 404
  );
}
