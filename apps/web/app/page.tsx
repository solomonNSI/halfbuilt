import { LandingForm } from "@/components/join/LandingForm";
import { BrandMark } from "@/components/ui/BrandMark";

export default function Home() {
  return (
    <main className="mx-auto flex min-h-screen max-w-3xl flex-col justify-center gap-12 px-6 py-16">
      <header>
        <BrandMark />
      </header>

      <div>
        <h1 className="sk-display text-[clamp(2.5rem,8vw,4.25rem)] leading-[1.05]">
          AI made code free.
          <br />
          Halfbuilt sells follow-through.
        </h1>
        <p className="mt-5 text-xl font-medium italic text-muted">
          Every halfbuilt project has another half.
        </p>
      </div>

      <LandingForm />
    </main>
  );
}