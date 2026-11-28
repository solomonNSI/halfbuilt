import { Suspense } from "react";
import { JoinPickClient } from "@/components/join/JoinPickClient";

export default function JoinPickPage() {
  return (
    <Suspense
      fallback={
        <main className="sk-page mx-auto min-h-screen w-full max-w-xl py-16">
          <p className="text-muted">Loading…</p>
        </main>
      }
    >
      <JoinPickClient />
    </Suspense>
  );
}