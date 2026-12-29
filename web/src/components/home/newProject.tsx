"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

import { Button } from "@/components/ui/button";
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

import { createProject } from "@/services/projects";
import { useProjects } from "@/stores/projects";
import { useFiles } from "@/stores/files";

import type { CreateProjectPayload } from "@/types";

const templates = [
    { id: "react", name: "React", entry: "src/App.tsx" },
    { id: "cpp", name: "C++", entry: "src/main.cpp" },
    { id: "java", name: "Java", entry: "src/Main.java" },
    { id: "py", name: "Python", entry: "src/main.py" },
    { id: "js", name: "JavaScript", entry: "src/index.js" },
] as const;

type Template = (typeof templates)[number];

const TEMPLATE_KEY_MAP = {
    react: "react",
    cpp: "cpp",
    java: "java",
    py: "python",
    js: "javascript",
} as const;

type TemplateId = keyof typeof TEMPLATE_KEY_MAP;

export function NewProject() {
    const router = useRouter();

    const addProject = useProjects((state) => state.addProject);

    const [selected, setSelected] = useState<Template | null>(null);
    const [name, setName] = useState("");
    const [pending, setPending] = useState(false);
    const [error, setError] = useState("");

    function open(template: Template) {
        setSelected(template);
        setName(`my-${template.id}-app`);
        setError("");
    }

    async function create() {
        if (!selected || !name.trim() || pending) return;

        setPending(true);
        setError("");

        try {
            const templateKey = TEMPLATE_KEY_MAP[
                selected.id as TemplateId
            ];

            const payload: CreateProjectPayload = {
                name: name.trim(),
                template: templateKey,
                visibility: "PRIVATE",
                description: "New Project",
            };

            // Backend creates project and all starter files.
            const project = await createProject(payload);

            // Update projects store.
            addProject(project);

            // Fetch persisted files.
            await useFiles.getState().fetchFiles(project.id);

            // Close dialog and open editor.
            setSelected(null);
            router.push(`/editor/${project.id}`);
        } catch (err) {
            console.error("Failed to create project:", err);

            setError(
                "Failed to create project. Please try again."
            );
        } finally {
            setPending(false);
        }
    }

    return (
        <section aria-labelledby="new-project">
            <h2
                id="new-project"
                className="mb-4 text-sm font-medium"
            >
                New project
            </h2>

            <div className="grid grid-cols-2 gap-px overflow-hidden rounded-lg border bg-border sm:grid-cols-5">
                {templates.map((template) => (
                    <button
                        key={template.id}
                        type="button"
                        onClick={() => open(template)}
                        className="bg-background px-4 py-5 text-left transition-colors last:col-span-2 hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring sm:last:col-span-1"
                    >
                        <span className="block text-sm font-medium">
                            {template.name}
                        </span>

                        <span className="mt-1 block font-mono text-xs text-muted-foreground">
                            {template.entry}
                        </span>
                    </button>
                ))}
            </div>

            <Dialog
                open={selected !== null}
                onOpenChange={(isOpen) => {
                    if (!isOpen && !pending) {
                        setSelected(null);
                    }
                }}
            >
                <DialogContent className="sm:max-w-md">
                    <DialogHeader>
                        <DialogTitle>
                            New {selected?.name} project
                        </DialogTitle>

                        <DialogDescription>
                            Starts with {selected?.entry}.
                        </DialogDescription>
                    </DialogHeader>

                    <div className="space-y-2 py-2">
                        <Label htmlFor="project-name">
                            Project name
                        </Label>

                        <Input
                            id="project-name"
                            value={name}
                            onChange={(e) => setName(e.target.value)}
                            onKeyDown={(e) => {
                                if (e.key === "Enter") {
                                    e.preventDefault();
                                    create();
                                }
                            }}
                            autoFocus
                            disabled={pending}
                        />

                        {error && (
                            <p
                                className="text-sm text-destructive"
                                role="alert"
                            >
                                {error}
                            </p>
                        )}
                    </div>

                    <DialogFooter>
                        <Button
                            onClick={create}
                            disabled={!name.trim() || pending}
                        >
                            {pending ? "Creating…" : "Create project"}
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </section>
    );
}
