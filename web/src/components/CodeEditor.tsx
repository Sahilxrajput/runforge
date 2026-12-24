    "use client";

    import dynamic from "next/dynamic";

    // Monaco, xterm and localStorage only exist in the browser, so skip server rendering.
    const Workbench = dynamic(() => import("@/components/Workbench"), {
    ssr: false,
    loading: () => <p className="p-6 text-sm text-muted">Loading editor…</p>,
    });

    export default function CodeEditor() {
    return <Workbench />;
    }
