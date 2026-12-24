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
import { useProjects } from "@/store/projects";
import { type Template, templates } from "@/types";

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
            const payload = {
                name: name.trim(),
                template: selected.id,
                visibility: "PRIVATE" as const,
                description: "New Project",
            };

            const project = await createProject(payload);

            // Update Zustand project list.
            addProject(project);

            setSelected(null);

            router.push(`/editor/${project.id}`);
        } catch (error) {
            console.error("Failed to create project:", error);
            setError("Couldn't create the project. Try again.");
        } finally {
            setPending(false);
        }
    }

    return (
        <section aria-labelledby="new-project">
            <h2 id="new-project" className="mb-4 text-sm font-medium">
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
                    if (!isOpen && !pending) setSelected(null);
                }}
            >
                <DialogContent className="sm:max-w-md">
                    <DialogHeader>
                        <DialogTitle>New {selected?.name} project</DialogTitle>
                        <DialogDescription>
                            Starts with {selected?.entry}.
                        </DialogDescription>
                    </DialogHeader>

                    <div className="space-y-2 py-2">
                        <Label htmlFor="project-name">Project name</Label>

                        <Input
                            id="project-name"
                            value={name}
                            onChange={(e) => setName(e.target.value)}
                            onKeyDown={(e) => e.key === "Enter" && create()}
                            autoFocus
                        />

                        {error && (
                            <p className="text-sm text-destructive" role="alert">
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
