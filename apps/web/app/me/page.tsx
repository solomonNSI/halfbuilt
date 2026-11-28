import { Suspense } from "react";
import { MePageClient } from "@/components/me/MePageClient";

export default function MePage() {
  return (
    <Suspense
      fallback={
        <main className="sk-page mx-auto min-h-screen w-full max-w-4xl py-16 pt-[max(2.5rem,env(safe-area-inset-top))]">
          <p className="text-muted">Loading…</p>
        </main>
      }
    >
      <MePageClient />
    </Suspense>
  );
}