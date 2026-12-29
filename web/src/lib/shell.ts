// A small simulated shell that operates on the in-browser workspace.
// To get a real shell, replace this with a WebSocket connected to a PTY on a server.
import { basename, dirname, isWithin, join } from "@/lib/paths";
import { has, isDir, useWorkspace } from "@/stores/workspace";

const c = (code: number, text: string) => `\x1b[${code}m${text}\x1b[0m`;

export const COMMANDS = [
  "help",
  "ls",
  "cd",
  "pwd",
  "cat",
  "mkdir",
  "touch",
  "rm",
  "mv",
  "echo",
  "tree",
  "open",
  "clear",
];

export function resolve(cwd: string, input: string) {
  const absolute =
    input.startsWith("/") || input === "~" || input.startsWith("~/");
  const parts = absolute ? [] : cwd.split("/").filter(Boolean);
  for (const part of input.replace(/^~/, "").split("/")) {
    if (!part || part === ".") continue;
    if (part === "..") parts.pop();
    else parts.push(part);
  }
  return parts.join("/");
}

export function children(dir: string) {
  const { entries } = useWorkspace.getState();
  return Object.keys(entries)
    .filter((p) => dirname(p) === dir)
    .sort(
      (a, b) =>
        Number(entries[b].type === "dir") - Number(entries[a].type === "dir") ||
        basename(a).localeCompare(basename(b)),
    );
}

const label = (path: string) => {
  const dir = isDir(useWorkspace.getState().entries, path);
  return dir ? c(34, `${basename(path)}/`) : basename(path);
};

function tree(dir: string, prefix = ""): string[] {
  const list = children(dir);
  return list.flatMap((path, i) => {
    const last = i === list.length - 1;
    const line = prefix + (last ? "└── " : "├── ") + label(path);
    return [line, ...tree(path, prefix + (last ? "    " : "│   "))];
  });
}

function tokenize(line: string) {
  return [...line.matchAll(/"([^"]*)"|'([^']*)'|(>>|>)|([^\s>"']+)/g)].map(
    (m) => ({
      value: m[1] ?? m[2] ?? m[3] ?? m[4],
      operator: m[3] !== undefined,
    }),
  );
}

export type Result = { output: string; cwd: string; clear?: boolean };

export function run(line: string, cwd: string): Result {
  const tokens = tokenize(line);
  if (!tokens.length) return { output: "", cwd };

  const redirectAt = tokens.findIndex((t) => t.operator);
  const redirect =
    redirectAt >= 0 ? tokens.slice(redirectAt, redirectAt + 2) : null;
  const [command, ...args] = tokens
    .slice(0, redirect ? redirectAt : undefined)
    .map((t) => t.value);
  const flags = args.filter((a) => a.startsWith("-"));
  const targets = args.filter((a) => !a.startsWith("-"));
  const store = () => useWorkspace.getState();
  const out: string[] = [];
  const fail = (message: string) => out.push(c(31, `${command}: ${message}`));
  let nextCwd = cwd;

  switch (command) {
    case "help":
      out.push(
        `Commands: ${COMMANDS.join("  ")}`,
        `Write to a file: ${c(32, 'echo "text" > file')} (or >> to append)`,
      );
      break;
    case "clear":
      return { output: "", cwd, clear: true };
    case "pwd":
      out.push(`/${cwd}`);
      break;
    case "ls": {
      const path = resolve(cwd, targets[0] ?? ".");
      if (isDir(store().entries, path))
        out.push(children(path).map(label).join("  "));
      else if (has(store().entries, path)) out.push(basename(path));
      else fail(`${targets[0]}: no such file or directory`);
      break;
    }
    case "tree":
      out.push(".", ...tree(cwd));
      break;
    case "cd": {
      const path = resolve(cwd, targets[0] ?? "~");
      if (isDir(store().entries, path)) nextCwd = path;
      else fail(`${targets[0]}: not a directory`);
      break;
    }
    case "cat":
    case "open":
      if (!targets.length) fail("missing file operand");
      for (const target of targets) {
        const path = resolve(cwd, target);
        const { entries } = store();
        if (!has(entries, path)) fail(`${target}: no such file`);
        else {
          const entry = entries[path];
          if (entry.type === "dir") fail(`${target}: is a directory`);
          else if (command === "open") store().openFile(path);
          else out.push(entry.content.replace(/\n$/, ""));
        }
      }
      break;
    case "mkdir":
    case "touch":
      if (!targets.length) fail("missing operand");
      for (const target of targets) {
        const path = resolve(cwd, target);
        if (command === "touch" && has(store().entries, path)) continue;
        const error = store().createEntry(
          path,
          command === "mkdir" ? "dir" : "file",
        );
        if (error) fail(`${target}: ${error}`);
      }
      break;
    case "rm":
      if (!targets.length) fail("missing operand");
      for (const target of targets) {
        const path = resolve(cwd, target);
        if (!path) fail("refusing to remove the workspace root");
        else if (!has(store().entries, path))
          fail(`${target}: no such file or directory`);
        else if (
          isDir(store().entries, path) &&
          !flags.some((f) => /r/i.test(f))
        )
          fail(`${target}: is a directory (use rm -r)`);
        else store().removePath(path);
      }
      break;
    case "mv": {
      if (targets.length !== 2) {
        fail("usage: mv <source> <destination>");
        break;
      }
      const from = resolve(cwd, targets[0]);
      let to = resolve(cwd, targets[1]);
      if (isDir(store().entries, to)) to = join(to, basename(from));
      const error = store().movePath(from, to);
      if (error) fail(error);
      else if (isWithin(cwd, from)) nextCwd = to + cwd.slice(from.length);
      break;
    }
    case "echo":
      out.push(args.join(" "));
      break;
    default:
      out.push(
        c(31, `${command}: command not found`),
        c(
          90,
          "This is a simulated shell with no language runtimes. Type 'help'.",
        ),
      );
  }

  if (redirect) {
    const [operator, target] = redirect;
    if (!target)
      return {
        output: c(31, "syntax error: missing file after redirect"),
        cwd,
      };
    if (command !== "echo")
      return { output: c(31, "redirect is only supported with echo"), cwd };
    const path = resolve(cwd, target.value);
    const text = `${out.join("\n")}\n`;
    const { entries } = store();
    if (!has(entries, path)) {
      const error = store().createEntry(path, "file", text);
      return { output: error ? c(31, `${target.value}: ${error}`) : "", cwd };
    }
    const entry = entries[path];
    if (entry.type === "dir")
      return { output: c(31, `${target.value}: is a directory`), cwd };
    store().writeFile(
      path,
      operator.value === ">>" ? entry.content + text : text,
    );
    return { output: "", cwd };
  }

  if (!isDir(store().entries, nextCwd)) nextCwd = "";
  return { output: out.filter(Boolean).join("\n"), cwd: nextCwd };
}
