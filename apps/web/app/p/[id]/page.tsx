import { Suspense } from "react";
import { ProjectDetailClient } from "@/components/me/ProjectDetailClient";

export default function ProjectPage() {
  return (
    <Suspense
      fallback={
        <main className="sk-page mx-auto w-full max-w-3xl py-16 pt-[max(2.5rem,env(safe-area-inset-top))]">
          <p className="text-muted">Loading…</p>
        </main>
      }
    >
      <ProjectDetailClient />
    </Suspense>
  );
}