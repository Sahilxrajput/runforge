// import { NewProject } from "@/components/home/new-project";
// import { ProjectList } from "@/components/home/project-list";
// import { getProjects } from "@/lib/projects";

// export default async function HomePage() {
//     const projects = await getProjects();

//     return (
//         <main className="mx-auto w-full max-w-3xl px-6 py-16 sm:py-24">
//             <header className="mb-14">
//                 <h1 className="text-3xl font-semibold tracking-tight">
//                     Open a project
//                 </h1>
//                 <p className="mt-3 text-muted-foreground">
//                     Start something new or continue where you left off.
//                 </p>
//             </header>

//             <div className="space-y-14">
//                 <NewProject />
//                 <ProjectList projects={projects} />
//             </div>
//         </main>
//     );
// }
import type { Metadata } from "next";
import { HomeView } from "@/components/home/home-view";

export const metadata: Metadata = { title: "Run Forge" };

export default function HomePage() {
    return <HomeView />;
}