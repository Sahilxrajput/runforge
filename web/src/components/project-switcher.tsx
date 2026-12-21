"use client";

import { PROJECT_TEMPLATES } from "@/lib/project-templates";
import { useWorkspace } from "@/store/workspace";
import type { ProjectType } from "@/types/project";

export function ProjectSwitcher() {
    const projectType = useWorkspace((state) => state.projectType);
    const loadProject = useWorkspace((state) => state.loadProject);

    const handleChange = (value: string) => {
        loadProject(value as ProjectType);
    };

    return (
        <div className="flex items-center gap-2">
            <select
                aria-label="Select project type"
                value={projectType}
                onChange={(event) => handleChange(event.target.value)}
                className="h-9 rounded-md border border-border bg-background px-3 text-sm outline-none focus:ring-2 focus:ring-ring"
            >
                {Object.entries(PROJECT_TEMPLATES).map(([type, template]) => (
                    <option key={type} value={type}>
                        {template.name}
                    </option>
                ))}
            </select>

            <span className="hidden text-xs text-muted-foreground sm:inline">
                {PROJECT_TEMPLATES[projectType].description}
            </span>
        </div>
    );
}