import { LandingForm } from "@/components/join/LandingForm";
import { LandingHero } from "@/components/join/LandingHero";
import { BrandMark } from "@/components/ui/BrandMark";
import { Kicker } from "@/components/ui/Kicker";
import { RoomCount } from "@/components/ui/RoomCount";

export default function Home() {
  return (
    <main className="sk-page mx-auto flex min-h-screen w-full max-w-3xl flex-col justify-center gap-8 py-10 pt-[max(2.5rem,env(safe-area-inset-top))] sm:gap-10 sm:py-16">
      <Kicker>/// STEP 0 / JOIN</Kicker>
      <header>
        <BrandMark />
      </header>

      <LandingHero />
      <RoomCount className="font-mono text-xs text-muted" />

      <div className="sk-terminal">
        <div className="panel-head">
          <span className="panel-head-title">
            <span className="panel-head-dot" aria-hidden />
            join.sh
          </span>
          <span className="panel-head-tag">LOCAL</span>
        </div>
        <div className="panel-inner">
          <h2 className="sk-section-head">Dig up your repos</h2>
          <div className="mt-6">
            <LandingForm />
          </div>
        </div>
      </div>
    </main>
  );
}