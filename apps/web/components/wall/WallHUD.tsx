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

export function WallHUD({
  stats,
  fixture,
  children,
}: {
  stats: WallStats;
  fixture?: boolean;
  children?: React.ReactNode;
}) {
  const [pop, setPop] = useState({ real: false, met: false, together: false });
  const prev = useRef({
    real: stats.realBuilders,
    met: stats.meetups,
    together: stats.buildingTogether,
  });
  const numRef = useRef<HTMLParagraphElement>(null);
  const metRef = useRef<HTMLParagraphElement>(null);
  const togetherRef = useRef<HTMLParagraphElement>(null);

  useEffect(() => {
    const before = prev.current;
    prev.current = {
      real: stats.realBuilders,
      met: stats.meetups,
      together: stats.buildingTogether,
    };
    const hits: { key: "real" | "met" | "together"; el: HTMLParagraphElement | null }[] = [];
    if (stats.realBuilders > before.real) hits.push({ key: "real", el: numRef.current });
    if (stats.meetups > before.met) hits.push({ key: "met", el: metRef.current });
    if (stats.buildingTogether > before.together) hits.push({ key: "together", el: togetherRef.current });
    if (!hits.length) return;
    setPop((current) => {
      const next = { ...current };
      for (const hit of hits) next[hit.key] = true;
      return next;
    });
    for (const hit of hits) {
      if (!hit.el) continue;
      const rect = hit.el.getBoundingClientRect();
      playPon({ x: rect.right - 8, y: rect.top + rect.height * 0.42 }, "wall");
    }
  }, [stats.realBuilders, stats.meetups, stats.buildingTogether]);

  return (
    <div className="pointer-events-none relative z-20 flex h-full min-h-0 flex-col gap-4 p-6 lg:p-8">
      <div className="flex shrink-0 flex-col gap-4 min-[1280px]:flex-row min-[1280px]:items-start min-[1280px]:justify-between min-[1280px]:gap-8">
        <div className="min-w-0">
          {fixture ? <Kicker className="mb-3">FIXTURE</Kicker> : null}
          <Kicker>REAL BUILDERS</Kicker>
          <p
            ref={numRef}
            onAnimationEnd={() => setPop((current) => ({ ...current, real: false }))}
            className={`${DISPLAY} text-[clamp(6.5rem,11vw,9rem)] text-fg ${pop.real ? "wall-squash" : ""}`}
          >
            {stats.realBuilders}
          </p>
          <p className="mt-3 max-w-xl font-mono text-2xl text-muted">
            seeded: {SEED_REPO_COUNT} real repos by @{SEED_GITHUB_LOGIN}
          </p>
        </div>
        <TermWindow file="room.stats" tag="LIVE" className="shrink-0" bodyClassName="flex flex-wrap justify-end gap-x-6 gap-y-3 px-6 py-4">
          <Stat
            label="pairs met"
            value={String(stats.meetups)}
            lime
            pop={pop.met}
            valueRef={metRef}
            onPopEnd={() => setPop((current) => ({ ...current, met: false }))}
          />
          <Stat
            label="building together"
            value={String(stats.buildingTogether)}
            lime
            pop={pop.together}
            valueRef={togetherRef}
            onPopEnd={() => setPop((current) => ({ ...current, together: false }))}
          />
          <Stat label="reviving" value={String(stats.reviving)} lime />
          <Stat label="shipped" value={String(stats.shipped)} />
          <Stat label="pot" value={euros(stats.potCents)} />
        </TermWindow>
      </div>
      <div className="flex min-h-0 flex-1 items-center justify-center overflow-hidden">{children}</div>
      <TermWindow file="join.now" tag="OPEN" className="w-fit max-w-full shrink-0" bodyClassName="px-7 py-5">
        <Kicker>JOIN AT</Kicker>
        <p className={`${DISPLAY} mt-2 text-5xl text-accent md:text-6xl`}>halfbuilt.solomon.wtf</p>
        <p className="mt-3 font-mono text-2xl text-muted">type your github username — 20 seconds</p>
      </TermWindow>
    </div>
  );
}

function Stat({
  label,
  value,
  lime = false,
  pop = false,
  valueRef,
  onPopEnd,
}: {
  label: string;
  value: string;
  lime?: boolean;
  pop?: boolean;
  valueRef?: React.Ref<HTMLParagraphElement>;
  onPopEnd?: () => void;
}) {
  return (
    <div className="text-right">
      <p className="font-mono text-lg uppercase tracking-[0.12em] text-muted">{label}</p>
      <p
        ref={valueRef}
        onAnimationEnd={onPopEnd}
        className={`${DISPLAY} text-4xl xl:text-5xl ${lime ? "text-accent" : "text-fg"} ${pop ? "wall-squash" : ""}`}
      >
        {value}
      </p>
    </div>
  );
}
