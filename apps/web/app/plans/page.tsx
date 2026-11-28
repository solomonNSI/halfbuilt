import { Suspense } from "react";
import { PlansScreen } from "@/components/plans/PlansScreen";

export default function PlansPage() {
  return (
    <Suspense
      fallback={
        <main className="sk-page mx-auto min-h-screen w-full max-w-4xl py-16">
          <p className="text-muted">Loading…</p>
        </main>
      }
    >
      <PlansScreen />
    </Suspense>
  );
}
