import {
    File,
    FileText,
    Folder,
    FolderOpen,
} from "lucide-react";

import type { IconType } from "react-icons";
import { VscJson } from "react-icons/vsc"; 
import {
    SiPython,
    SiJavascript,
    SiTypescript,
    SiReact,
    SiHtml5,
    SiCss,
    SiGo,
    SiC,
    SiCplusplus,
    SiRust,
    SiPhp,
    SiRuby,
    SiKotlin,
    SiSwift,
    SiDart,
    SiVuedotjs,
    SiSvelte,
    SiMarkdown,
    SiYaml,
    SiDocker,
    SiGraphql,
    SiPostgresql,
    SiMysql,
    SiMongodb,
    SiRedis,
    SiSass,
    SiTailwindcss,
    SiPrisma,
    SiVite,
    SiNodedotjs,
    SiNextdotjs,
} from "react-icons/si";

import {
    FaJava,
    FaFilePdf,
    FaFileImage,
    FaFileCode,
} from "react-icons/fa6";

type FileIconProps = {
    name: string;
    dir?: boolean;
    open?: boolean;
};

type IconConfig = [IconType, string];

const ICONS: Record<string, IconConfig> = {
    // Programming languages
    py: [SiPython, "#3776AB"],
    js: [SiJavascript, "#F7DF1E"],
    mjs: [SiJavascript, "#F7DF1E"],
    cjs: [SiJavascript, "#F7DF1E"],
    ts: [SiTypescript, "#3178C6"],
    java: [FaJava, "#E76F00"],
    go: [SiGo, "#00ADD8"],
    c: [SiC, "#A8B9CC"],
    h: [SiC, "#A8B9CC"],
    cpp: [SiCplusplus, "#00599C"],
    cc: [SiCplusplus, "#00599C"],
    cxx: [SiCplusplus, "#00599C"],
    hpp: [SiCplusplus, "#00599C"],
    rs: [SiRust, "#DEA584"],
    php: [SiPhp, "#777BB4"],
    rb: [SiRuby, "#CC342D"],
    kt: [SiKotlin, "#7F52FF"],
    kts: [SiKotlin, "#7F52FF"],
    swift: [SiSwift, "#F05138"],
    dart: [SiDart, "#0175C2"],

    // Frontend
    jsx: [SiReact, "#61DAFB"],
    tsx: [SiReact, "#61DAFB"],
    vue: [SiVuedotjs, "#4FC08D"],
    svelte: [SiSvelte, "#FF3E00"],
    html: [SiHtml5, "#E34F26"],
    css: [SiCss, "#1572B6"],
    scss: [SiSass, "#CC6699"],
    sass: [SiSass, "#CC6699"],
    tailwind: [SiTailwindcss, "#06B6D4"],

    // Data and configuration
    json: [VscJson, "#F5C542"],
    jsonc: [VscJson, "#F5C542"],
    yaml: [SiYaml, "#CB171E"],
    yml: [SiYaml, "#CB171E"],
    md: [SiMarkdown, "#A1A1AA"],
    mdx: [SiMarkdown, "#A1A1AA"],
    sql: [SiMysql, "#4479A1"],
    graphql: [SiGraphql, "#E10098"],
    gql: [SiGraphql, "#E10098"],

    // Frameworks and tooling
    prisma: [SiPrisma, "#5A67D8"],
    vite: [SiVite, "#646CFF"],
    next: [SiNextdotjs, "#FFFFFF"],
    node: [SiNodedotjs, "#5FA04E"],

    // Databases
    db: [SiMongodb, "#47A248"],
    mongodb: [SiMongodb, "#47A248"],
    redis: [SiRedis, "#DC382D"],
    postgres: [SiPostgresql, "#4169E1"],

    // Other files
    pdf: [FaFilePdf, "#F40F02"],
    png: [FaFileImage, "#A78BFA"],
    jpg: [FaFileImage, "#A78BFA"],
    jpeg: [FaFileImage, "#A78BFA"],
    gif: [FaFileImage, "#A78BFA"],
    svg: [FaFileImage, "#FFB13B"],
    webp: [FaFileImage, "#A78BFA"],
};

const SPECIAL_FILES: Record<string, IconConfig> = {
    dockerfile: [SiDocker, "#2496ED"],
    ".dockerignore": [SiDocker, "#2496ED"],
    ".gitignore": [FaFileCode, "#F05032"],
    ".env": [FaFileCode, "#ECD53F"],
    ".npmrc": [FaFileCode, "#CB3837"],
    "package.json": [SiNodedotjs, "#5FA04E"],
    "package-lock.json": [SiNodedotjs, "#5FA04E"],
    "tsconfig.json": [SiTypescript, "#3178C6"],
    "schema.prisma": [SiPrisma, "#5A67D8"],
    "vite.config.ts": [SiVite, "#646CFF"],
    "next.config.js": [SiNextdotjs, "#FFFFFF"],
    "next.config.ts": [SiNextdotjs, "#FFFFFF"],
};

export function getFileIcon(name: string): IconConfig {
    const lower = name.toLowerCase();

    if (SPECIAL_FILES[lower]) {
        return SPECIAL_FILES[lower];
    }

    const ext = lower.split(".").pop() ?? "";

    return ICONS[ext] ?? [File, "currentColor"];
}

export function FileIcon({ name, dir, open }: FileIconProps) {
    const shared = "size-4 shrink-0";

    if (dir) {
        const Icon = open ? FolderOpen : Folder;
        return <Icon className={`${shared} text-[#8fa8c9]`} />;
    }

    const ext = name.split(".").pop()?.toLowerCase() ?? "";

    if (["md", "mdx", "txt"].includes(ext)) {
        return <FileText className={`${shared} text-muted`} />;
    }

    const [Icon, color] = getFileIcon(name);

    return <Icon className={`${shared} p-px`} color={color} />;
}
