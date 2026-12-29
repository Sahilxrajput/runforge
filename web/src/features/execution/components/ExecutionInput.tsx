"use client";

import { useState, type FormEvent } from "react";

interface ExecutionInputProps {
    running: boolean;
    sendInput: (value: string) => Promise<void>;
}

export default function ExecutionInput({
    running,
    sendInput,
}: ExecutionInputProps) {
    const [input, setInput] = useState("");
    const [error, setError] = useState<string | null>(null);
    const [sending, setSending] = useState(false);

    const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault();

        if (!input.trim() || !running || sending) return;

        try {
            setSending(true);
            setError(null);

            await sendInput(input);
            setInput("");
        } catch (err) {
            setError(
                err instanceof Error
                    ? err.message
                    : "Failed to send input.",
            );
        } finally {
            setSending(false);
        }
    };

    return (
        <>
            <form
                onSubmit={handleSubmit}
                className="flex shrink-0 items-center gap-2 border-t border-white/10 p-3"
            >
                <span className="font-mono text-xs text-green-400">&gt;</span>

                <input
                    value={input}
                    onChange={(event) => setInput(event.target.value)}
                    disabled={!running || sending}
                    placeholder={
                        running
                            ? "Enter program input..."
                            : "No active execution"
                    }
                    className="min-w-0 flex-1 bg-transparent font-mono text-xs text-white outline-none placeholder:text-muted-foreground disabled:cursor-not-allowed"
                />

                <button
                    type="submit"
                    disabled={!running || !input.trim() || sending}
                    className="rounded bg-white/10 px-3 py-1.5 text-xs text-white transition hover:bg-white/20 disabled:cursor-not-allowed disabled:opacity-40"
                >
                    {sending ? "Sending..." : "Send"}
                </button>
            </form>

            {error && (
                <p className="px-3 pb-2 text-xs text-red-400">{error}</p>
            )}
        </>
    );
}