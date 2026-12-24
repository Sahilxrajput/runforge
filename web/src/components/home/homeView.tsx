
"use client";

import { useEffect, useState } from "react";
import { AuthSection } from "@/components/home/authSection";
import { NewProject } from "@/components/home/newProject";
import { ProjectList } from "@/components/home/projectList";
import { SiteHeader } from "@/components/home/siteHeader";
import { authClient } from "@/lib/auth-client";
import { useProjects } from "@/store/projects";

export function HomeView() {
    const { data: session, isPending } = authClient.useSession();
    const [ready, setReady] = useState(false);

    const projects = useProjects((state) => state.projects);
    const loading = useProjects((state) => state.loading);
    const error = useProjects((state) => state.error);
    const fetchProjects = useProjects((state) => state.fetchProjects);

    const userId = session?.user.id;
    const isGuest = Boolean(session?.user.isAnonymous);

    useEffect(() => {
        if (!isPending) setReady(true);
    }, [isPending]);

    // Fetch projects when the authenticated user changes.
    useEffect(() => {
        if (userId) {
            fetchProjects();
        }
    }, [userId, fetchProjects]);

    return (
        <div className="h-dvh overflow-y-auto">
            <SiteHeader
                user={session ? {
                    name: session.user.name,
                    isGuest
                } : undefined}
            />

            <main className="mx-auto w-full max-w-3xl px-6 py-16 sm:py-20">
                {!ready ? (
                    <p className="text-center text-sm text-muted-foreground">
                        Loading…
                    </p>
                ) : session ? (
                    <div className="space-y-14">
                        <h1 className="text-3xl font-semibold tracking-tight">
                            Open a project
                        </h1>

                        <NewProject />

                        {error ? (
                            <p role="alert" className="text-sm text-destructive">
                                {error}
                            </p>
                        ) : loading ? (
                            <p className="text-sm text-muted-foreground">
                                Loading projects…
                            </p>
                        ) : (
                            <ProjectList projects={projects} />
                        )}

                        {isGuest && (
                            <div className="border-t pt-14">
                                <AuthSection isGuest />
                            </div>
                        )}
                    </div>
                ) : (
                    <AuthSection />
                )}
            </main>
        </div>
    );
}
