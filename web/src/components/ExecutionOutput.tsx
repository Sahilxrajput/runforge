"use client";

import { useEffect, useRef } from "react";
import { useExecutionContext } from "@/providers/ExecutionProvider";

export default function ExecutionOutput() {
    const {
        execution,
        error,
    } = useExecutionContext();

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
