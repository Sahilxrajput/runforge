"use client";

import { useEffect, useRef } from "react";

interface OutputStreamProps {
    stdout: string;
    stderr: string;
    error: string | null;
    running: boolean;
}

export default function OutputStream({
    stdout,
    stderr,
    error,
    running,
}: OutputStreamProps) {
    const outputRef = useRef<HTMLDivElement>(null);

    useEffect(() => {
        const element = outputRef.current;
        if (!element) return;

        element.scrollTop = element.scrollHeight;
    }, [stdout, stderr, error]);

    return (
        <div
            ref={outputRef}
            className="min-h-0 flex-1 overflow-auto p-4 font-mono text-xs leading-6"
        >
            {stdout && (
                <pre className="whitespace-pre-wrap break-words text-[#d7dae0]">
                    {stdout}
                </pre>
            )}

            {stderr && (
                <pre className="mt-2 whitespace-pre-wrap break-words text-red-400">
                    {stderr}
                </pre>
            )}

            {error && (
                <pre className="mt-2 whitespace-pre-wrap break-words text-red-400">
                    {error}
                </pre>
            )}

            {!stdout && !stderr && !error && running && (
                <span className="text-muted-foreground">
                    Waiting for program output...
                </span>
            )}
        </div>
    );
}