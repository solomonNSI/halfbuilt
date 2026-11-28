import { LandingForm } from "@/components/join/LandingForm";
import { Card } from "@/components/ui/Card";

export default function Home() {
  return (
    <main className="mx-auto flex min-h-screen max-w-4xl flex-col justify-center gap-10 px-6 py-20">
      <Card className="rounded-3xl border-line bg-gradient-to-b from-panel to-bg p-10">
        <p className="text-sm font-medium uppercase tracking-widest text-accent">Halfbuilt</p>
        <h1 className="mt-4 text-5xl font-semibold leading-tight tracking-tight md:text-6xl">
          AI made code free.
          <br />
          Halfbuilt sells follow-through.
        </h1>
        <p className="mt-4 text-xl text-muted">Every halfbuilt project has another half.</p>
      </Card>

      <LandingForm />
    </main>
  );
}