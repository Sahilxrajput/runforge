import type { Execution } from "@/features/execution/types/execution.types";

interface ExecutionStatusBarProps {
    execution: Execution;
}

export default function ExecutionStatusBar({
    execution,
}: ExecutionStatusBarProps) {
    const successful = execution.exitCode === 0;

    return (
        <div className="flex h-8 shrink-0 items-center justify-between border-t border-white/10 px-3 text-[11px]">
            <span className="text-muted-foreground">
                {execution.status}
                {execution.durationMs !== null &&
                    ` · ${execution.durationMs} ms`}
            </span>

            {execution.exitCode !== null && (
                <span
                    className={
                        successful ? "text-green-400" : "text-red-400"
                    }
                >
                    Exit code: {execution.exitCode}
                </span>
            )}
        </div>
    );
}