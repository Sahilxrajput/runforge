"use client";

import { useEffect, useRef, useState } from "react";
import { useExecutionContext } from "@/providers/ExecutionProvider";

export default function ExecutionOutput() {
    const { execution, error, sendInput } = useExecutionContext();
    const [input, setInput] = useState("");
    const [inputError, setInputError] = useState<string | null>(null);

    const outputRef = useRef<HTMLDivElement>(null);

    useEffect(() => {
        console.log("[ExecutionOutput] Current execution:", execution);
    }, [execution]);

    useEffect(() => {
        const element = outputRef.current;

        if (!element) return;

        element.scrollTop = element.scrollHeight;
    }, [execution?.stdout, execution?.stderr]);

    const running =
        execution?.status === "RUNNING" ||
        execution?.status === "QUEUED";

    const handleSendInput = async (event: React.FormEvent<HTMLFormElement>) => {
        event.preventDefault();

        if (!input.length || !running) return;

        try {
            setInputError(null);
            await sendInput(input);
            setInput("");
        } catch (err) {
            setInputError(
                err instanceof Error ? err.message : "Failed to send input.",
            );
        }
    };

    if (!execution) {
        return (
            <div className="flex h-full items-center justify-center text-xs text-muted-foreground">
                Run a file to see its output here.
            </div>
        );
    }

    return (
        <div className="flex h-full min-h-0 flex-col bg-[#121418]">
            <div
                ref={outputRef}
                className="min-h-0 flex-1 overflow-auto p-4 font-mono text-xs leading-6"
            >
                {execution.stdout && (
                    <pre className="whitespace-pre-wrap break-words text-[#d7dae0]">
                        {execution.stdout}
                    </pre>
                )}

                {execution.stderr && (
                    <pre className="mt-2 whitespace-pre-wrap break-words text-red-400">
                        {execution.stderr}
                    </pre>
                )}

                {error && (
                    <pre className="mt-2 whitespace-pre-wrap break-words text-red-400">
                        {error}
                    </pre>
                )}

                {!execution.stdout &&
                    !execution.stderr &&
                    running && (
                        <span className="text-muted-foreground">
                            Waiting for program output...
                        </span>
                    )}
            </div>

            <form
                onSubmit={handleSendInput}
                className="flex shrink-0 items-center gap-2 border-t border-white/10 p-3"
            >
                <span className="font-mono text-xs text-green-400">&gt;</span>

                <input
                    value={input}
                    onChange={(event) => setInput(event.target.value)}
                    disabled={!running}
                    placeholder={running ? "Enter program input..." : "No active execution"}
                    className="min-w-0 flex-1 bg-transparent font-mono text-xs text-white outline-none placeholder:text-muted-foreground disabled:cursor-not-allowed"
                />

                <button
                    type="submit"
                    disabled={!running || !input.length}
                    className="rounded bg-white/10 px-3 py-1.5 text-xs text-white hover:bg-white/20 disabled:cursor-not-allowed disabled:opacity-40"
                >
                    Send
                </button>
            </form>

            {inputError && (
                <p className="px-3 pb-2 text-xs text-red-400">{inputError}</p>
            )}

            <div className="flex h-8 shrink-0 items-center justify-between border-t border-white/10 px-3 text-[11px]">
                <span className="text-muted-foreground">
                    {execution.status}
                    {execution.durationMs !== null &&
                        ` · ${execution.durationMs} ms`}
                </span>

                {execution.exitCode !== null && (
                    <span
                        className={
                            execution.exitCode === 0
                                ? "text-green-400"
                                : "text-red-400"
                        }
                    >
                        Exit code: {execution.exitCode}
                    </span>
                )}
            </div>
        </div>
    );
}
