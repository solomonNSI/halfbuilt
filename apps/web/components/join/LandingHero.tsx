"use client";

import { useEffect, useRef } from "react";
import { fxBurstAt, fxSfxAt, applyPitchPalette } from "@/components/sakuga/fx";

export function LandingHero() {
  const heroRef = useRef<HTMLDivElement>(null);
  const played = useRef(false);

  useEffect(() => {
    if (played.current || !heroRef.current) return;
    played.current = true;
    const paletteTimer = window.setInterval(() => applyPitchPalette(), 40);
    const t = window.setTimeout(() => {
      applyPitchPalette();
      window.clearInterval(paletteTimer);
      if (heroRef.current) {
        fxBurstAt(heroRef.current, { r: 56 });
        fxSfxAt(heroRef.current, "don");
      }
    }, 420);
    return () => {
      window.clearTimeout(t);
      window.clearInterval(paletteTimer);
    };
  }, []);

  return (
    <div ref={heroRef}>
        <h1 className="sk-display text-[clamp(2rem,7vw,3.25rem)]">
          AI made code free.
          <br />
          We sell <span className="sk-lime">follow-through.</span>
        </h1>
        <p className="mt-5 text-base leading-relaxed text-muted sm:text-[15px]">
          Every halfbuilt project has <span className="text-fg">another half.</span>
        </p>
    </div>
  );
}