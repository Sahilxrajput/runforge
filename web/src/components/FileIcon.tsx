import { File, FileText, Folder, FolderOpen } from "lucide-react";
import type { IconType } from "react-icons";
import { SiCss, SiDocker, SiHtml5, SiJavascript, SiJson, SiPython, SiReact, SiTypescript } from "react-icons/si";

const ICONS: Record<string, [IconType, string]> = {
  py: [SiPython, "#5a9fd4"],
  js: [SiJavascript, "#e8d44d"],
  ts: [SiTypescript, "#4a90d9"],
  jsx: [SiReact, "#61dafb"],
  tsx: [SiReact, "#61dafb"],
  json: [SiJson, "#cbb457"],
  html: [SiHtml5, "#e8724c"],
  css: [SiCss, "#8c7ae6"],
};

export function FileIcon({ name, dir, open }: { name: string; dir?: boolean; open?: boolean }) {
  const shared = "size-4 shrink-0";
  if (dir) {
    const Icon = open ? FolderOpen : Folder;
    return <Icon className={`${shared} text-[#8fa8c9]`} />;
  }
  if (name.toLowerCase() === "dockerfile") return <SiDocker className={shared} color="#4a9fe0" />;
  const ext = name.split(".").pop()?.toLowerCase() ?? "";
  if (Object.hasOwn(ICONS, ext)) {
    const [Icon, color] = ICONS[ext];
    return <Icon className={`${shared} p-px`} color={color} />;
  }
  const Icon = ext === "md" || ext === "txt" ? FileText : File;
  return <Icon className={`${shared} text-muted`} />;
}
