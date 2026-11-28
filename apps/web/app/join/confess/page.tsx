import { Suspense } from "react";
import { JoinConfessClient } from "@/components/join/JoinConfessClient";

export default function JoinConfessPage() {
  return (
    <Suspense
      fallback={
        <main className="sk-page mx-auto min-h-screen w-full max-w-xl py-16">
          <p className="text-muted">Loading…</p>
        </main>
      }
    >
      <JoinConfessClient />
    </Suspense>
  );
}