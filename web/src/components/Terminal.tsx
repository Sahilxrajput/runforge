"use client";

import { FitAddon } from "@xterm/addon-fit";
import { Terminal as XTerm } from "@xterm/xterm";
import "@xterm/xterm/css/xterm.css";
import { useEffect, useRef } from "react";
import { basename } from "@/lib/paths";
import { children, COMMANDS, resolve, run } from "@/lib/shell";
import { isDir, useWorkspace } from "@/store/workspace";

export default function Terminal({ visible }: { visible: boolean }) {
  const host = useRef<HTMLDivElement>(null);
  const term = useRef<XTerm>(null);

  useEffect(() => {
    const xterm = new XTerm({
      cursorBlink: true,
      fontFamily: 'ui-monospace, "JetBrains Mono", Menlo, Consolas, monospace',
      fontSize: 13,
      lineHeight: 1.35,
      theme: {
        background: "#121418",
        foreground: "#d7dae0",
        cursor: "#6ea8fe",
        selectionBackground: "#2f3b52",
        red: "#e5646e",
        green: "#a5d68a",
        blue: "#6ea8fe",
      },
    });
    const fit = new FitAddon();
    xterm.loadAddon(fit);
    xterm.open(host.current!);
    term.current = xterm;

    let cwd = "";
    let line = "";
    let cursor = 0;
    let historyIndex = 0;
    const history: string[] = [];

    const prompt = () => `\x1b[32m➜\x1b[0m \x1b[34m~${cwd ? `/${cwd}` : ""}\x1b[0m $ `;

    // Redraws the whole input line, including input that has wrapped onto several rows.
    let cursorRow = 0;
    const redraw = () => {
      const promptWidth = prompt().replace(/\x1b\[[0-9;]*m/g, "").length;
      if (cursorRow) xterm.write(`\x1b[${cursorRow}A`);
      xterm.write(`\r\x1b[J${prompt()}${line}`);
      const end = promptWidth + line.length;
      if (end && end % xterm.cols === 0) xterm.write("\r\n");
      const endRow = Math.floor(end / xterm.cols);
      const target = promptWidth + cursor;
      cursorRow = Math.floor(target / xterm.cols);
      if (endRow > cursorRow) xterm.write(`\x1b[${endRow - cursorRow}A`);
      xterm.write("\r");
      if (target % xterm.cols) xterm.write(`\x1b[${target % xterm.cols}C`);
    };

    const setLine = (value: string, at = value.length) => {
      line = value;
      cursor = at;
      redraw();
    };

    const newPrompt = () => {
      cursorRow = 0;
      setLine("");
    };

    const complete = () => {
      const before = line.slice(0, cursor);
      const word = before.slice(before.lastIndexOf(" ") + 1);
      const slash = word.lastIndexOf("/") + 1;
      const dirPart = word.slice(0, slash);
      const partial = word.slice(slash);
      const { entries } = useWorkspace.getState();
      const options = before.includes(" ")
        ? children(resolve(cwd, dirPart || "."))
            .filter((p) => basename(p).startsWith(partial))
            .map((p) => basename(p) + (isDir(entries, p) ? "/" : " "))
        : COMMANDS.filter((name) => name.startsWith(partial)).map((name) => `${name} `);
      if (!options.length) return;
      let common = options[0];
      for (const option of options) while (!option.startsWith(common)) common = common.slice(0, -1);
      if (common.length > partial.length) {
        const added = common.slice(partial.length);
        setLine(before + added + line.slice(cursor), cursor + added.length);
      } else if (options.length > 1) {
        xterm.write(`\r\n${options.join("  ")}\r\n`);
        cursorRow = 0;
        redraw();
      }
    };

    const submit = () => {
      cursor = line.length;
      redraw();
      xterm.write("\r\n");
      if (line.trim()) history.push(line);
      historyIndex = history.length;
      const result = run(line, cwd);
      cwd = result.cwd;
      if (result.clear) xterm.write("\x1b[2J\x1b[3J\x1b[H");
      if (result.output) xterm.write(`${result.output.replace(/\n/g, "\r\n")}\r\n`);
      newPrompt();
    };

    const KEYS: Record<string, () => void> = {
      "\r": submit,
      "\t": complete,
      "\x7f": () => cursor && setLine(line.slice(0, cursor - 1) + line.slice(cursor), cursor - 1),
      "\x1b[3~": () => setLine(line.slice(0, cursor) + line.slice(cursor + 1), cursor),
      "\x1b[D": () => setLine(line, Math.max(0, cursor - 1)),
      "\x1b[C": () => setLine(line, Math.min(line.length, cursor + 1)),
      "\x1b[H": () => setLine(line, 0),
      "\x1b[F": () => setLine(line, line.length),
      "\x1b[A": () => {
        if (!history.length) return;
        historyIndex = Math.max(0, historyIndex - 1);
        setLine(history[historyIndex]);
      },
      "\x1b[B": () => {
        historyIndex = Math.min(history.length, historyIndex + 1);
        setLine(history[historyIndex] ?? "");
      },
      "\x03": () => {
        xterm.write("^C\r\n");
        newPrompt();
      },
      "\x0c": () => {
        xterm.write("\x1b[2J\x1b[3J\x1b[H");
        cursorRow = 0;
        redraw();
      },
    };

    xterm.onData((data) => {
      if (Object.hasOwn(KEYS, data)) return void KEYS[data]();
      if (data.startsWith("\x1b")) return;
      // Typed characters or a paste; pasted newlines run each command.
      for (const char of data.replace(/\r\n?|\n/g, "\r")) {
        if (char === "\r") submit();
        else if (char >= " ") setLine(line.slice(0, cursor) + char + line.slice(cursor), cursor + 1);
      }
    });

    xterm.writeln("\x1b[90mSimulated shell on your workspace. Type 'help' to begin.\x1b[0m");
    newPrompt();

    const observer = new ResizeObserver(() => {
      // Fitting a collapsed panel would shrink the terminal to nothing.
      if (host.current && host.current.clientHeight > 30) fit.fit();
    });
    observer.observe(host.current!);

    return () => {
      observer.disconnect();
      xterm.dispose();
    };
  }, []);

  useEffect(() => {
    if (visible) term.current?.focus();
  }, [visible]);

  return <div ref={host} className="h-full w-full overflow-hidden" />;
}
