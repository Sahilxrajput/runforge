"use client";

import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { authClient } from "@/lib/auth-client";

interface SiteHeaderProps {
    user?: { name: string; isGuest: boolean };
}

export function SiteHeader({ user }: SiteHeaderProps) {
    const router = useRouter();

    async function signOut() {
        await authClient.signOut();
        router.refresh();
    }

    return (
        <header className="flex h-16 items-center justify-between border-b px-6">
            <span className="font-mono text-sm font-semibold">Run Forge</span>
            {user && (
                <div className="flex items-center gap-3">
                    <span className="max-w-40 truncate text-sm text-muted-foreground">
                        {user.isGuest ? "Guest" : user.name}
                    </span>
                    {!user.isGuest && (
                        <Button variant="ghost" size="sm" onClick={signOut}>
                            Sign out
                        </Button>
                    )}
                </div>
            )}
        </header>
    );
}