"use client";

import {
    createContext,
    useContext,
    type ReactNode,
} from "react";

import { useExecution } from "@/features/execution/hooks/useExecution";

type ExecutionContextValue = ReturnType<typeof useExecution>;

const ExecutionContext =
    createContext<ExecutionContextValue | null>(null);

interface Props {
    workspaceId: string | null;
    children: ReactNode;
}

export default function ExecutionProvider({
    workspaceId,
    children,
}: Props) {
    const executionState = useExecution(workspaceId);

    return (
        <ExecutionContext.Provider value={executionState}>
            {children}
        </ExecutionContext.Provider>
    );
}

export function useExecutionContext() {
    const context = useContext(ExecutionContext);

    if (!context) {
        throw new Error(
            "useExecutionContext must be used inside ExecutionProvider.",
        );
    }

    return context;
}