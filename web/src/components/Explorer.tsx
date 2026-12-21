"use client";

import { ChevronRight, CopyMinus, FilePlus, FolderPlus } from "lucide-react";
import { useRef, useState, type DragEvent, type ReactNode } from "react";
import { FileIcon } from "@/components/FileIcon";
import { ConfirmDialog } from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuSeparator,
  ContextMenuTrigger,
} from "@/components/ui/context-menu";
import { Tooltip } from "@/components/ui/tooltip";
import { basename, dirname } from "@/lib/paths";
import { children } from "@/lib/shell";
import { cn } from "@/lib/utils";
import { isDir, join, useWorkspace, type Entry } from "@/store/workspace";

type Editing =
  | { mode: "create"; parent: string; type: Entry["type"] }
  | { mode: "rename"; path: string };

const DRAG_TYPE = "application/x-workspace-path";
const indent = (depth: number) => ({ paddingLeft: 12 + depth * 12 });

function NameInput({
  initial,
  onSubmit,
  onCancel,
}: {
  initial: string;
  onSubmit: (name: string) => string | null;
  onCancel: () => void;
}) {
  const [value, setValue] = useState(initial);
  const [error, setError] = useState<string | null>(null);
  const done = useRef(false);

  const commit = (fromBlur: boolean) => {
    if (done.current) return;
    const name = value.trim();
    if (!name || name === initial) {
      done.current = true;
      return onCancel();
    }
    const problem = onSubmit(name);
    if (!problem) done.current = true;
    else if (fromBlur) {
      done.current = true;
      onCancel();
    } else setError(problem);
  };

  return (
    <div className="relative min-w-0 flex-1">
      <input
        autoFocus
        value={value}
        aria-label="Name"
        spellCheck={false}
        onFocus={(e) => {
          const dot = initial.lastIndexOf(".");
          e.target.setSelectionRange(0, dot > 0 ? dot : initial.length);
        }}
        onChange={(e) => {
          setValue(e.target.value);
          setError(null);
        }}
        onBlur={() => commit(true)}
        onClick={(e) => e.stopPropagation()}
        onKeyDown={(e) => {
          e.stopPropagation();
          if (e.key === "Enter") commit(false);
          if (e.key === "Escape") {
            done.current = true;
            onCancel();
          }
        }}
        className={cn(
          "w-full rounded-sm border bg-background px-1.5 text-[13px] leading-5 outline-none",
          error ? "border-destructive" : "border-primary",
        )}
      />
      {error && (
        <p role="alert" className="absolute inset-x-0 top-6 z-10 rounded-sm border border-destructive bg-popover px-2 py-1 text-xs">
          {error}
        </p>
      )}
    </div>
  );
}

export default function Explorer() {
  const { entries, expanded, activePath } = useWorkspace();
  const { createEntry, movePath, removePath, openFile, toggleDir, expand, collapseAll } =
    useWorkspace.getState();
  const [selected, setSelected] = useState("");
  const [editing, setEditing] = useState<Editing | null>(null);
  const [deleting, setDeleting] = useState<string | null>(null);
  const [dropTarget, setDropTarget] = useState<string | null>(null);

  // Menu actions wait until the menu has closed; otherwise its focus trap steals focus from the input.
  const pending = useRef<(() => void) | null>(null);
  const later = (action: () => void) => () => {
    pending.current = action;
  };

  const startCreate = (target: string, type: Entry["type"]) => {
    const parent = isDir(entries, target) ? target : dirname(target);
    expand(parent);
    setEditing({ mode: "create", parent, type });
  };

  const dropHandlers = (dir: string) => ({
    onDragOver: (e: DragEvent) => {
      if (!e.dataTransfer.types.includes(DRAG_TYPE)) return;
      e.preventDefault();
      e.stopPropagation();
      setDropTarget(dir);
    },
    onDrop: (e: DragEvent) => {
      e.preventDefault();
      e.stopPropagation();
      setDropTarget(null);
      const from = e.dataTransfer.getData(DRAG_TYPE);
      if (from && dirname(from) !== dir && !movePath(from, join(dir, basename(from)))) expand(dir);
    },
  });

  const createRow = (parent: string, depth: number): ReactNode =>
    editing?.mode === "create" &&
    editing.parent === parent && (
      <div className="flex h-7 items-center gap-1.5 pr-2" style={indent(depth)}>
        <span className="w-3.5 shrink-0" />
        <FileIcon name="" dir={editing.type === "dir"} />
        <NameInput
          initial=""
          onCancel={() => setEditing(null)}
          onSubmit={(name) => {
            const path = join(editing.parent, name);
            const error = createEntry(path, editing.type);
            if (error) return error;
            setEditing(null);
            setSelected(path);
            if (editing.type === "file") openFile(path);
            return null;
          }}
        />
      </div>
    );

  const menu = (path: string) => (
    <ContextMenuContent
      onCloseAutoFocus={(e) => {
        if (!pending.current) return;
        e.preventDefault();
        pending.current();
        pending.current = null;
      }}
    >
      <ContextMenuItem onSelect={later(() => startCreate(path, "file"))}>New File</ContextMenuItem>
      <ContextMenuItem onSelect={later(() => startCreate(path, "dir"))}>New Folder</ContextMenuItem>
      {path && (
        <>
          <ContextMenuSeparator />
          <ContextMenuItem onSelect={later(() => setEditing({ mode: "rename", path }))}>
            Rename <kbd className="text-xs text-muted">F2</kbd>
          </ContextMenuItem>
          <ContextMenuItem className="text-destructive" onSelect={() => setDeleting(path)}>
            Delete <kbd className="text-xs text-muted">Del</kbd>
          </ContextMenuItem>
        </>
      )}
    </ContextMenuContent>
  );

  const renderDir = (dir: string, depth: number): ReactNode => (
    <>
      {createRow(dir, depth)}
      {children(dir).map((path) => {
        const folder = isDir(entries, path);
        const open = expanded.includes(path);
        const name = basename(path);
        const renaming = editing?.mode === "rename" && editing.path === path;
        return (
          <div key={path}>
            <ContextMenu>
              <ContextMenuTrigger asChild onContextMenu={(e) => e.stopPropagation()}>
                <div
                  role="treeitem"
                  tabIndex={0}
                  aria-expanded={folder ? open : undefined}
                  aria-selected={selected === path}
                  draggable={!renaming}
                  onDragStart={(e) => e.dataTransfer.setData(DRAG_TYPE, path)}
                  onDragEnd={() => setDropTarget(null)}
                  {...dropHandlers(folder ? path : dirname(path))}
                  onContextMenu={() => setSelected(path)}
                  onClick={(e) => {
                    e.stopPropagation();
                    setSelected(path);
                    if (folder) toggleDir(path);
                    else openFile(path);
                  }}
                  onKeyDown={(e) => {
                    if (renaming) return;
                    if (e.key === "F2") setEditing({ mode: "rename", path });
                    else if (e.key === "Delete" || (e.metaKey && e.key === "Backspace")) setDeleting(path);
                    else if (e.key === "Enter" || e.key === " ") e.currentTarget.click();
                    else return;
                    e.preventDefault();
                  }}
                  style={indent(depth)}
                  className={cn(
                    "flex h-7 cursor-pointer items-center gap-1.5 pr-2 text-[13px] outline-none select-none hover:bg-accent/60 focus-visible:ring-1 focus-visible:ring-primary/60 focus-visible:ring-inset",
                    (activePath === path || selected === path) && "bg-accent",
                    dropTarget === path && "bg-primary/20",
                  )}
                >
                  <ChevronRight
                    className={cn("size-3.5 shrink-0 text-muted transition-transform", open && "rotate-90", !folder && "invisible")}
                  />
                  <FileIcon name={name} dir={folder} open={open} />
                  {renaming ? (
                    <NameInput
                      initial={name}
                      onCancel={() => setEditing(null)}
                      onSubmit={(next) => {
                        const to = join(dirname(path), next);
                        const error = movePath(path, to);
                        if (error) return error;
                        setEditing(null);
                        setSelected(to);
                        return null;
                      }}
                    />
                  ) : (
                    <span className="truncate">{name}</span>
                  )}
                </div>
              </ContextMenuTrigger>
              {menu(path)}
            </ContextMenu>
            {folder && open && renderDir(path, depth + 1)}
          </div>
        );
      })}
    </>
  );

  const actions = [
    { label: "New File", icon: FilePlus, run: () => startCreate(selected, "file") },
    { label: "New Folder", icon: FolderPlus, run: () => startCreate(selected, "dir") },
    { label: "Collapse All", icon: CopyMinus, run: collapseAll },
  ];

  return (
    <div className="flex h-full flex-col bg-panel">
      <div className="flex h-10 shrink-0 items-center justify-between pl-4">
        <span className="truncate text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">Explorer</span>
        <div className="flex">
          {actions.map(({ label, icon: Icon, run }) => (
            <Tooltip key={label} label={label}>
              <Button className={"mr-1"} size="icon" aria-label={label} onClick={run}>
                <Icon className="size-4" />
              </Button>
            </Tooltip>
          ))}
        </div>
      </div>

      <ContextMenu>
        <ContextMenuTrigger asChild>
          <div
            role="tree"
            aria-label="Files"
            className={cn("min-h-0 flex-1 overflow-auto pb-8", dropTarget === "" && "bg-primary/10")}
            onClick={() => setSelected("")}
            onContextMenu={() => setSelected("")}
            {...dropHandlers("")}
          >
            {renderDir("", 0)}
          </div>
        </ContextMenuTrigger>
        {menu("")}
      </ContextMenu>

      <ConfirmDialog
        open={deleting !== null}
        title={`Delete "${basename(deleting ?? "")}"?`}
        description={
          deleting && isDir(entries, deleting)
            ? "This folder and everything inside it will be permanently deleted."
            : "This file will be permanently deleted."
        }
        confirmLabel="Delete"
        onClose={() => setDeleting(null)}
        onConfirm={() => {
          if (deleting) removePath(deleting);
          setSelected("");
        }}
      />
    </div>
  );
}
