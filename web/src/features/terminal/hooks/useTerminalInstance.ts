"use client";

import {
    useCallback,
    useEffect,
    useRef,
    type RefObject,
} from "react";

import { Terminal as XTerm } from "@xterm/xterm";
import { FitAddon } from "@xterm/addon-fit";

import { TERMINAL_OPTIONS } from "@/features/terminal/utils/terminal.constants";

interface UseTerminalInstanceOptions {
    host: RefObject<HTMLDivElement | null>;
}

export function useTerminalInstance({
    host,
}: UseTerminalInstanceOptions) {
    const terminal = useRef<XTerm | null>(null);
    const fitAddon = useRef<FitAddon | null>(null);

    const focus = useCallback(() => {
        terminal.current?.focus();
    }, []);

    const clear = useCallback(() => {
        terminal.current?.clear();
    }, []);

    const reset = useCallback(() => {
        terminal.current?.reset();
    }, []);

    const fit = useCallback(() => {
        try {
            fitAddon.current?.fit();
        } catch {
            // Terminal may be hidden or have zero dimensions.
        }
    }, []);

    useEffect(() => {
        const element = host.current;

        if (!element) return;

        const xterm = new XTerm(TERMINAL_OPTIONS);
        const addon = new FitAddon();

        xterm.loadAddon(addon);
        xterm.open(element);

        terminal.current = xterm;
        fitAddon.current = addon;

        const observer = new ResizeObserver(() => {
            if (element.clientHeight <= 30) return;

            try {
                addon.fit();
            } catch {
                // Ignore resize errors.
            }
        });

        observer.observe(element);

        const frame = requestAnimationFrame(() => {
            try {
                addon.fit();
            } catch {
                // Dimensions may not be available yet.
            }
        });

        return () => {
            cancelAnimationFrame(frame);
            observer.disconnect();
            xterm.dispose();

            if (terminal.current === xterm) {
                terminal.current = null;
                fitAddon.current = null;
            }
        };
    }, [host]);

    return {
        terminal,
        focus,
        clear,
        reset,
        fit,
    };
}