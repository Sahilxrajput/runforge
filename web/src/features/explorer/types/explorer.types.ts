import type { Entry } from "@/types";

export type Editing =
  | { mode: "create"; parent: string; type: Entry["type"] }
  | { mode: "rename"; path: string };

export const DRAG_TYPE = "application/x-workspace-path";

export const indent = (depth: number) => ({
  paddingLeft: 12 + depth * 12,
});
