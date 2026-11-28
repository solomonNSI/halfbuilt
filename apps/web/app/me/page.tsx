import { Suspense } from "react";
import { MePageClient } from "@/components/me/MePageClient";

export default function MePage() {
  return (
    <Suspense
      fallback={
        <main className="mx-auto min-h-screen max-w-4xl px-6 py-16">
          <p className="text-muted">Loading…</p>
        </main>
      }
    >
      <MePageClient />
    </Suspense>
  );
}