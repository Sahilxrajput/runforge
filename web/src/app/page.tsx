import type { Metadata } from "next";
import { HomeView } from "@/components/home/homeView";

export const metadata: Metadata = { title: "Run Forge" };

export default function HomePage() {
    return <HomeView />;
}