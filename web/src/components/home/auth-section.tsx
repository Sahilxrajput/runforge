"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { authClient } from "@/lib/auth-client";

export function AuthSection({ isGuest = false }: { isGuest?: boolean }) {
    const router = useRouter();
    const [isRegister, setIsRegister] = useState(isGuest);
    const [pending, setPending] = useState(false);
    const [error, setError] = useState("");

    async function run(action: () => Promise<{ error: { message?: string } | null }>) {
        setPending(true);
        setError("");
        try {
            const { error } = await action();
            if (error) setError(error.message ?? "Something went wrong. Try again.");
            else router.refresh();
        } catch(e:any) {
            console.log("error: ", e)
            setError("Couldn’t reach the server. Try again.");
        } finally {
            setPending(false);
        }
    }

    function submit(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        const data = new FormData(event.currentTarget);
        const email = String(data.get("email"));
        const password = String(data.get("password"));
        run(() =>
            isRegister
                ? authClient.signUp.email({ name: String(data.get("name")), email, password })
                : authClient.signIn.email({ email, password }),
        );
    }

    const title = isGuest
        ? "Keep your projects"
        : isRegister
            ? "Create your account"
            : "Sign in to Run Forge";

    return (
        <section aria-labelledby="auth-title" className="mx-auto w-full max-w-sm">
            <h2 id="auth-title" className="text-2xl font-semibold tracking-tight">
                {title}
            </h2>
            <p className="mt-2 text-sm text-muted-foreground">
                {isGuest
                    ? "Sign in or register so you can return to your work."
                    : "Write and run code in your browser."}
            </p>

            <form onSubmit={submit} className="mt-8 space-y-4">
                {isRegister && (
                    <div className="space-y-2">
                        <Label htmlFor="name">Name</Label>
                        <Input id="name" name="name" autoComplete="name" required />
                    </div>
                )}
                <div className="space-y-2">
                    <Label htmlFor="email">Email</Label>
                    <Input id="email" name="email" type="email" autoComplete="email" required />
                </div>
                <div className="space-y-2">
                    <Label htmlFor="password">Password</Label>
                    <Input
                        id="password"
                        name="password"
                        type="password"
                        autoComplete={isRegister ? "new-password" : "current-password"}
                        minLength={8}
                        required
                    />
                </div>
                {error && (
                    <p role="alert" className="text-sm text-destructive">
                        {error}
                    </p>
                )}
                <Button type="submit" className="w-full" disabled={pending}>
                    {isRegister ? "Create account" : "Sign in"}
                </Button>
            </form>

            {!isGuest && (
                <Button
                    variant="outline"
                    className="mt-3 w-full"
                    disabled={pending}
                    onClick={() => run(() => authClient.signIn.anonymous())}
                >
                    Continue as guest
                </Button>
            )}

            <Button
                variant="link"
                className="mt-4 w-full text-muted-foreground"
                onClick={() => {
                    setIsRegister(!isRegister);
                    setError("");
                }}
            >
                {isRegister ? "Have an account? Sign in" : "New here? Create an account"}
            </Button>
        </section>
    );
}