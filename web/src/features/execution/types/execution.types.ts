import type {
  ExecutionOutputEvent,
  ExecutionCompletedEvent,
  ExecutionErrorEvent,
} from "@/lib/socket/socket.types";

export type ExecutionStatus =
  | "IDLE"
  | "QUEUED"
  | "RUNNING"
  | "COMPLETED"
  | "FAILED"
  | "TIMED_OUT"
  | "CANCELLED";

export interface Execution {
  id: string;
  status: ExecutionStatus;
  stdout: string;
  stderr: string;
  exitCode: number | null;
  durationMs: number | null;
}

export interface PendingOutput {
  stdout: string;
  stderr: string;
  completed?: ExecutionCompletedEvent;
}

export interface ExecutionEvents {
  output: ExecutionOutputEvent;
  completed: ExecutionCompletedEvent;
  error: ExecutionErrorEvent;
}
