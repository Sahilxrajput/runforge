"use client";

import { useState } from "react";
import Link from "next/link";
import { Input } from "@/components/ui/input";
import type { Project } from "@/types";

const TEMPLATE_NAMES: Record<string, string> = {
    node: "Node.js",
    javascript: "JavaScript",
    python: "Python",
    java: "Java",
    cpp: "C++",
    react: "React",
};

export function ProjectList({ projects }: { projects: Project[] }) {
    const [query, setQuery] = useState("");

    const results = projects.filter((project) =>
        project.name.toLowerCase().includes(query.trim().toLowerCase()),
    );

    return (
        <section aria-labelledby="your-projects">
            <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <h2 id="your-projects" className="text-sm font-medium">
                    Your projects
                </h2>

                <Input
                    type="search"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder="Search projects"
                    aria-label="Search projects"
                    className="sm:w-60"
                />
            </div>

            {results.length === 0 ? (
                <p className="rounded-lg border border-dashed px-4 py-12 text-center text-sm text-muted-foreground">
                    {projects.length === 0
                        ? "No projects yet. Pick a language above to create one."
                        : "No projects match your search."}
                </p>
            ) : (
                <ul className="divide-y border-y">
                    {results.map((project) => (
                        <li key={project.id}>
                            <Link
                                href={`/editor/${project.id}`}
                                className="flex items-center justify-between gap-4 px-2 py-4 transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
                            >
                                <span className="min-w-0">
                                    <span className="block truncate text-sm font-medium">
                                        {project.name}
                                    </span>

                                    <span className="mt-1 block text-xs text-muted-foreground">
                                        {TEMPLATE_NAMES[project.template] ??
                                            project.template}
                                    </span>
                                </span>

                                <span className="shrink-0 text-xs text-muted-foreground">
                                    {new Date(project.updatedAt).toLocaleDateString()}
                                </span>
                            </Link>
                        </li>
                    ))}
                </ul>
            )}
        </section>
    );
}
