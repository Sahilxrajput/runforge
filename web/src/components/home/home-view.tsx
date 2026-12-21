"use client";

import { useEffect, useState } from "react";
import { AuthSection } from "@/components/home/auth-section";
import { NewProject } from "@/components/home/new-project";
import { ProjectList } from "@/components/home/project-list";
import { SiteHeader } from "@/components/home/site-header";
import { authClient } from "@/lib/auth-client";
import { getProjects, type Project } from "@/lib/projects";

export function HomeView() {
    const { data: session, isPending } = authClient.useSession();
    const [ready, setReady] = useState(false);
    const [projects, setProjects] = useState<Project[] | null>(null);
    const [failed, setFailed] = useState(false);
    const userId = session?.user.id;
    const isGuest = Boolean(session?.user.isAnonymous);

    // Show the loading state on first load only, so the form is never reset.
    useEffect(() => {
        if (!isPending) setReady(true);
    }, [isPending]);

    useEffect(() => {
        setProjects(null);
        setFailed(false);
        if (!userId) return;
        let current = true;
        getProjects()
            .then((list) => current && setProjects(list))
            .catch(() => current && setFailed(true));
        return () => {
            current = false;
        };
    }, [userId]);

    return (
        // The page scrolls here because globals.css hides overflow on body.
        <div className="h-dvh overflow-y-auto">
            <SiteHeader
                user={session ? { name: session.user.name, isGuest } : undefined}
            />
            <main className="mx-auto w-full max-w-3xl px-6 py-16 sm:py-20">
                {!ready ? (
                    <p className="text-center text-sm text-muted-foreground">Loading…</p>
                ) : session ? (
                    <div className="space-y-14">
                        <h1 className="text-3xl font-semibold tracking-tight">
                            Open a project
                        </h1>
                        <NewProject />
                        {failed ? (
                            <p role="alert" className="text-sm text-destructive">
                                Couldn’t load your projects. Refresh to try again.
                            </p>
                        ) : projects ? (
                            <ProjectList projects={projects} />
                        ) : (
                            <p className="text-sm text-muted-foreground">Loading projects…</p>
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