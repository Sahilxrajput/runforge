"use client";

import { useExecutionContext } from "@/features/execution/providers/ExecutionProvider";

import OutputStream from "./OutputStream";
import ExecutionInput from "./ExecutionInput";
import ExecutionStatusBar from "./ExecutionStatusBar";

export default function ExecutionOutput() {
    const { execution, error, sendInput } = useExecutionContext();

    if (!execution) {
        return (
            <div className="flex h-full items-center justify-center text-xs text-muted-foreground">
                Run a file to see its output here.
            </div>
        );
    }

    const running =
        execution.status === "RUNNING" ||
        execution.status === "QUEUED";

    return (
        <div className="flex h-full min-h-0 flex-col bg-[#121418]">
            <OutputStream
                stdout={execution.stdout}
                stderr={execution.stderr}
                error={error}
                running={running}
            />

            <ExecutionInput
                running={running}
                sendInput={sendInput}
            />

            <ExecutionStatusBar execution={execution} />
        </div>
    );
}