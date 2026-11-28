"use client";

import { useEffect, useRef, useState } from "react";
import type { WallStats } from "@halfbuilt/shared";
import { SEED_GITHUB_LOGIN, SEED_REPO_COUNT } from "@halfbuilt/shared";
import { playPon } from "./fx";
import { DISPLAY, Kicker, TermWindow } from "./TermWindow";
import "./wallShow.css";

function euros(cents: number): string {
  return new Intl.NumberFormat("en-IE", {
    style: "currency",
    currency: "EUR",
    maximumFractionDigits: 0,
  }).format(cents / 100);
}

export function WallHUD({ stats, fixture }: { stats: WallStats; fixture?: boolean }) {
  const [pop, setPop] = useState(false);
  const prev = useRef(stats.realBuilders);
  const numRef = useRef<HTMLParagraphElement>(null);

  useEffect(() => {
    const before = prev.current;
    prev.current = stats.realBuilders;
    if (stats.realBuilders <= before) return;
    setPop(true);
    const el = numRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    playPon({ x: rect.right - 8, y: rect.top + rect.height * 0.42 }, "wall");
  }, [stats.realBuilders]);

  return (
    <div className="pointer-events-none absolute inset-0 z-20 flex flex-col justify-between p-8 md:p-10">
      <div className="flex items-start justify-between gap-8">
        <div>
          {fixture ? <Kicker className="mb-3">FIXTURE</Kicker> : null}
          <Kicker>REAL BUILDERS</Kicker>
          <p
            ref={numRef}
            onAnimationEnd={() => setPop(false)}
            className={`${DISPLAY} text-[clamp(6.5rem,11vw,9rem)] text-fg ${pop ? "wall-squash" : ""}`}
          >
            {stats.realBuilders}
          </p>
          <p className="mt-3 max-w-xl font-mono text-2xl text-muted">
            seeded: {SEED_REPO_COUNT} real repos by @{SEED_GITHUB_LOGIN}
          </p>
        </div>
        <TermWindow file="room.stats" tag="LIVE" bodyClassName="flex gap-8 px-6 py-4">
          <Stat label="reviving" value={String(stats.reviving)} lime />
          <Stat label="shipped" value={String(stats.shipped)} />
          <Stat label="pot" value={euros(stats.potCents)} />
        </TermWindow>
      </div>
      <TermWindow file="join.now" tag="OPEN" className="w-fit max-w-full" bodyClassName="px-7 py-5">
        <Kicker>JOIN AT</Kicker>
        <p className={`${DISPLAY} mt-2 text-5xl text-accent md:text-6xl`}>halfbuilt.solomon.wtf</p>
        <p className="mt-3 font-mono text-2xl text-muted">type your github username — 20 seconds</p>
      </TermWindow>
    </div>
  );
}

function Stat({ label, value, lime = false }: { label: string; value: string; lime?: boolean }) {
  return (
    <div className="min-w-[8.5rem] text-right">
      <p className="font-mono text-xl uppercase tracking-[0.14em] text-muted">{label}</p>
      <p className={`${DISPLAY} text-5xl ${lime ? "text-accent" : "text-fg"}`}>{value}</p>
    </div>
  );
}
