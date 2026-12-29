import type { RefObject } from "react";

export interface TerminalProps {
  visible: boolean;
  workspaceId: string | null;
}

export interface UseTerminalOptions {
  workspaceId: string | null;
  visible: boolean;
  host: RefObject<HTMLDivElement | null>;
}

export interface TerminalEvent {
  workspaceId?: string;
  terminalId?: string;
  data?: string;
  error?: string;
  message?: string;
  exitCode?: number;
  signal?: string;
}

export type TerminalStatus =
  | "waiting"
  | "connecting"
  | "starting"
  | "connected"
  | "disconnected"
  | "error";
