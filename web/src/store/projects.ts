import { create } from "zustand";
import type { Project } from "@/types";
import { getProjects, getProjectById } from "@/services/projects";

interface ProjectsState {
  projects: Project[];
  loading: boolean;
  error: string | null;

  fetchProjects: () => Promise<void>;
  fetchProjectById: (id: string) => Promise<void>;
  addProject: (project: Project) => void;
  setProjects: (projects: Project[]) => void;
  clearProjects: () => void;
}

export const useProjects = create<ProjectsState>((set, get) => ({
  projects: [],
  loading: false,
  error: null,

  fetchProjects: async () => {
    try {
      set({ loading: true, error: null });

      const projects = await getProjects();

      set({ projects, loading: false });
    } catch {
      set({
        error: "Failed to fetch projects",
        loading: false,
      });
    }
  },

  fetchProjectById: async (id) => {
    // Don't fetch if the project is already available.
    if (get().projects.some((project) => project.id === id)) {
      return;
    }

    try {
      const project = await getProjectById(id);

      set((state) => {
        // Avoid duplicate entries.
        const exists = state.projects.some((item) => item.id === project.id);

        return {
          projects: exists
            ? state.projects.map((item) =>
                item.id === project.id ? project : item,
              )
            : [project, ...state.projects],
        };
      });
    } catch {
      set({ error: "Failed to fetch project" });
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
