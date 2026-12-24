import { create } from "zustand";
import type { Project } from "@/types";
import { getProjects } from "@/services/projects";

interface ProjectsState {
  projects: Project[];
  loading: boolean;
  error: string | null;

  fetchProjects: () => Promise<void>;
  addProject: (project: Project) => void;
  setProjects: (projects: Project[]) => void;
}

export const useProjects = create<ProjectsState>((set) => ({
  projects: [],
  loading: false,
  error: null,

  fetchProjects: async () => {
    try {
      set({ loading: true, error: null });

      const projects = await getProjects();

      set({ projects, loading: false });
    } catch (error) {
      set({
        error: "Failed to fetch projects",
        loading: false,
      });
    }
  },
  addProject: (project) =>
    set((state) => ({
      projects: [project, ...state.projects],
    })),
  setProjects: (projects) => set({ projects }),
  clearProjects: () =>
    set({
      projects: [],
      loading: false,
      error: null,
    }),
}));
