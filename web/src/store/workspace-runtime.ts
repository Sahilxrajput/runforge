import { create } from "zustand";
import {
  createWorkspace,
  startWorkspace,
  stopWorkspace,
  type Workspace,
  type WorkspaceStatus,
} from "@/services/workspaces";

interface WorkspaceRuntimeState {
  projectId: string | null;
  workspace: Workspace | null;
  status: WorkspaceStatus | null;
  error: string | null;
  initializing: boolean;

  initialize: (projectId: string) => Promise<Workspace | null>;
  stop: () => Promise<void>;
  reset: () => void;
}

const initializationJobs = new Map<string, Promise<Workspace | null>>();

export const useWorkspaceRuntime = create<WorkspaceRuntimeState>(
  (set, get) => ({
    projectId: null,
    workspace: null,
    status: null,
    error: null,
    initializing: false,

    initialize: async (projectId) => {
      set({
        projectId,
        error: null,
        initializing: true,
        ...(get().projectId !== projectId
          ? { workspace: null, status: null }
          : {}),
      });

      const existingJob = initializationJobs.get(projectId);

      if (existingJob) {
        return existingJob;
      }

      const job = (async (): Promise<Workspace | null> => {
        try {
          const existing = await createWorkspace({ projectId });

          let readyWorkspace = existing;

          if (existing.status !== "RUNNING") {
            readyWorkspace = await startWorkspace(existing.id);
          }

          if (get().projectId === projectId) {
            set({
              workspace: readyWorkspace,
              status: readyWorkspace.status,
              error: null,
            });
          }

          return readyWorkspace;
        } catch (error) {
          const message =
            error instanceof Error
              ? error.message
              : "Failed to initialize workspace";

          if (get().projectId === projectId) {
            set({
              workspace: null,
              status: "ERROR",
              error: message,
            });
          }

          return null;
        } finally {
          initializationJobs.delete(projectId);

          if (get().projectId === projectId) {
            set({ initializing: false });
          }
        }
      })();

      initializationJobs.set(projectId, job);

      return job;
    },

    stop: async () => {
      const { workspace } = get();
      if (!workspace) return;

      try {
        const stopped = await stopWorkspace(workspace.id);

        if (get().workspace?.id === workspace.id) {
          set({
            workspace: stopped,
            status: stopped.status,
            error: null,
          });
        }
      } catch (error) {
        set({
          error:
            error instanceof Error ? error.message : "Failed to stop workspace",
        });
      }
    },

    reset: () => {
      set({
        projectId: null,
        workspace: null,
        status: null,
        error: null,
        initializing: false,
      });
    },
  }),
);
