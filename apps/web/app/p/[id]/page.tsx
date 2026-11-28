import { Suspense } from "react";
import { ProjectDetailClient } from "@/components/me/ProjectDetailClient";

export default function ProjectPage() {
  return (
    <Suspense
      fallback={
        <main className="mx-auto max-w-3xl px-6 py-16">
          <p className="text-muted">Loading…</p>
        </main>
      }
    >
      <ProjectDetailClient />
    </Suspense>
  );
}