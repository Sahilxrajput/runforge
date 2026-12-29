
"use client";

import { useRef, useState } from "react";
import { cn } from "@/lib/utils";

interface ExplorerNameInputProps {
    initial: string;
    onSubmit: (name: string) => Promise<string | null>;
    onCancel: () => void;
    onChange?: (value: string) => void;
}

export default function ExplorerNameInput({
    initial,
    onSubmit,
    onCancel,
    onChange,
}: ExplorerNameInputProps) {
    const [value, setValue] = useState(initial);
    const [error, setError] = useState<string | null>(null);
    const [submitting, setSubmitting] = useState(false);

    const done = useRef(false);

    const commit = async (fromBlur: boolean) => {
        if (done.current || submitting) return;

        const name = value.trim();

        if (!name || name === initial) {
            done.current = true;
            onCancel();
            return;
        }

        setSubmitting(true);

        try {
            const problem = await onSubmit(name);

            if (!problem) {
                done.current = true;
            } else if (fromBlur) {
                done.current = true;
                onCancel();
            } else {
                setError(problem);
            }
        } finally {
            setSubmitting(false);
        }
    };

    return (
        <div className="relative min-w-0 flex-1">
            <input
                autoFocus
                disabled={submitting}
                value={value}
                aria-label="Name"
                spellCheck={false}
                onFocus={(e) => {
                    const dot = initial.lastIndexOf(".");

                    e.target.setSelectionRange(
                        0,
                        dot > 0 ? dot : initial.length
                    );
                }}
                onChange={(e) => {
                    setValue(e.target.value);
                    onChange?.(e.target.value);
                    setError(null);
                }}
                onBlur={() => void commit(true)}
                onClick={(e) => e.stopPropagation()}
                onKeyDown={(e) => {
                    e.stopPropagation();

                    if (e.key === "Enter") {
                        void commit(false);
                    }

                    if (e.key === "Escape") {
                        done.current = true;
                        onCancel();
                    }
                }}
                className={cn(
                    "w-full rounded-sm border bg-background px-1.5 text-[13px] leading-5 outline-none",
                    error ? "border-destructive" : "border-primary"
                )}
            />

            {error && (
                <p
                    role="alert"
                    className="absolute inset-x-0 top-6 z-10 rounded-sm border border-destructive bg-popover px-2 py-1 text-xs"
                >
                    {error}
                </p>
            )}
        </div>
    );
}
