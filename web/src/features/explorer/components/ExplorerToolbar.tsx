"use client";

import { CopyMinus, FilePlus, FolderPlus } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Tooltip } from "@/components/ui/tooltip";

interface ExplorerToolbarProps {
    onNewFile: () => void;
    onNewFolder: () => void;
    onCollapseAll: () => void;
}

export default function ExplorerToolbar({
    onNewFile,
    onNewFolder,
    onCollapseAll,
}: ExplorerToolbarProps) {
    const actions = [
        {
            label: "New File",
            icon: FilePlus,
            run: onNewFile,
        },
        {
            label: "New Folder",
            icon: FolderPlus,
            run: onNewFolder,
        },
        {
            label: "Collapse All",
            icon: CopyMinus,
            run: onCollapseAll,
        },
    ];

    return (
        <div className="flex">
            {actions.map(({ label, icon: Icon, run }) => (
                <Tooltip key={label} label={label}>
                    <Button
                        className="mr-1"
                        size="icon"
                        aria-label={label}
                        onClick={run}
                    >
                        <Icon className="size-4" />
                    </Button>
                </Tooltip>
            ))}
        </div>
    );
}
