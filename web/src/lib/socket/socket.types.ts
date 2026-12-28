export interface SocketError {
  message: string;
}

export interface WorkspaceJoinResponse {
  success: boolean;
  message?: string;
}

export interface WorkspaceEvent {
  workspaceId: string;
}

export interface ExecutionOutputEvent extends WorkspaceEvent {
  executionId: string;
  stream: "stdout" | "stderr";
  data: string;
}

export interface ExecutionCompletedEvent extends WorkspaceEvent {
  executionId: string;
  status: "COMPLETED" | "FAILED" | "TIMED_OUT" | "CANCELLED";
  exitCode: number;
  durationMs: number;
}

export interface ExecutionErrorEvent extends WorkspaceEvent {
  executionId?: string;
  error: string;
}
