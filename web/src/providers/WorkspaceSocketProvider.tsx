
"use client";

import {
    createContext,
    useCallback,
    useContext,
    useEffect,
    useMemo,
    useState,
    type ReactNode,
} from "react";

import type { Socket } from "socket.io-client";

import { createWorkspaceSocket } from "@/lib/socket/socket";
import type { WorkspaceJoinResponse } from "@/lib/socket/socket.types";

type ConnectionStatus =
    | "connecting"
    | "connected"
    | "disconnected"
    | "error";

interface WorkspaceSocketContextValue {
    socket: Socket | null;
    status: ConnectionStatus;
    isReady: boolean;
    joinWorkspace: () => Promise<void>;
}

interface WorkspaceSocketProviderProps {
    workspaceId: string | null;
    children: ReactNode;
}

const WorkspaceSocketContext =
    createContext<WorkspaceSocketContextValue | null>(null);

export default function WorkspaceSocketProvider({
    workspaceId,
    children,
}: WorkspaceSocketProviderProps) {
    const [socket, setSocket] = useState<Socket | null>(null);
    const [status, setStatus] =
        useState<ConnectionStatus>("disconnected");
    const [isReady, setIsReady] = useState(false);

    useEffect(() => {
        if (!workspaceId) {
            return;
        }

        const workspaceSocket = createWorkspaceSocket();

        setSocket(workspaceSocket);
        setStatus("connecting");
        setIsReady(false);

        const handleConnect = () => {
            setStatus("connected");

            workspaceSocket.emit(
                "terminal:join",
                { workspaceId },
                (response: WorkspaceJoinResponse) => {
                    setIsReady(response.success);
                },
            );
        };

        const handleDisconnect = () => {
            setStatus("disconnected");
            setIsReady(false);
        };

        const handleConnectError = () => {
            setStatus("error");
            setIsReady(false);
        };

        workspaceSocket.on("connect", handleConnect);
        workspaceSocket.on("disconnect", handleDisconnect);
        workspaceSocket.on("connect_error", handleConnectError);

        workspaceSocket.connect();

        return () => {
            workspaceSocket.off("connect", handleConnect);
            workspaceSocket.off("disconnect", handleDisconnect);
            workspaceSocket.off("connect_error", handleConnectError);

            workspaceSocket.disconnect();
        };
    }, [workspaceId]);

    const joinWorkspace = useCallback((): Promise<void> => {
        return new Promise((resolve, reject) => {
            if (!workspaceId || !socket?.connected) {
                reject(new Error("Workspace socket is not connected."));
                return;
            }

            socket.emit(
                "terminal:join",
                { workspaceId },
                (response: WorkspaceJoinResponse) => {
                    if (!response.success) {
                        reject(
                            new Error(
                                response.message ??
                                "Failed to join workspace.",
                            ),
                        );
                        return;
                    }

                    setIsReady(true);
                    resolve();
                },
            );
        });
    }, [workspaceId, socket]);

    const contextValue = useMemo<WorkspaceSocketContextValue>(
        () => ({
            socket: workspaceId ? socket : null,
            status: workspaceId ? status : "disconnected",
            isReady: workspaceId ? isReady : false,
            joinWorkspace,
        }),
        [workspaceId, socket, status, isReady, joinWorkspace],
    );

    return (
        <WorkspaceSocketContext.Provider value={contextValue}>
            {children}
        </WorkspaceSocketContext.Provider>
    );
}

export function useWorkspaceSocket() {
    const context = useContext(WorkspaceSocketContext);

    if (!context) {
        throw new Error(
            "useWorkspaceSocket must be used inside WorkspaceSocketProvider.",
        );
    }

    return context;
}
