"use client";

import * as Menu from "@radix-ui/react-context-menu";
import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";

export const ContextMenu = Menu.Root;
export const ContextMenuTrigger = Menu.Trigger;

export function ContextMenuContent({ className, ...props }: ComponentProps<typeof Menu.Content>) {
  return (
    <Menu.Portal>
      <Menu.Content
        className={cn("z-50 min-w-48 rounded-lg border border-border bg-popover p-1 shadow-xl", className)}
        {...props}
      />
    </Menu.Portal>
  );
}

export function ContextMenuItem({ className, ...props }: ComponentProps<typeof Menu.Item>) {
  return (
    <Menu.Item
      className={cn(
        "flex cursor-pointer items-center justify-between gap-6 rounded-md px-2.5 py-1.5 text-[13px] outline-none data-highlighted:bg-accent",
        className,
      )}
      {...props}
    />
  );
}

export const ContextMenuSeparator = () => <Menu.Separator className="my-1 h-px bg-border" />;
