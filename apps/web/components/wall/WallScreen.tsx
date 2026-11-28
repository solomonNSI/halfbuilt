"use client";

import dynamic from "next/dynamic";
import { useEffect, useRef, useState } from "react";
import { SpotlightCard, type SpotlightView } from "./SpotlightCard";
import { WallHUD } from "./WallHUD";
import { motionAllowed, paintSakugaPitch, playEnter, playGogo, playLeave, playSoftImpact, sakugaReady } from "./fx";
import "./wallShow.css";
import { useSpotlight } from "./useSpotlight";
import { useWallFeed } from "./useWallFeed";

const HalfbuiltGraph = dynamic(
  () => import("@/components/graph/HalfbuiltGraph").then((m) => m.HalfbuiltGraph),
  { ssr: false },
);

type Pt = { x: number; y: number };

function spotlightKey(view: SpotlightView): string {
  if (view.type === "event") return view.item.eventId;
  return `reviving:${view.login}:${view.deadlineAt}`;
}

function enterWord(view: SpotlightView): "don" | "pon" | "kachi" | null {
  if (view.type === "reviving") return null;
  switch (view.item.kind) {
    case "stake_active":
    case "shipped":
    case "refunded":
      return "don";
    case "join":
    case "scan_done":
      return "pon";
    case "missed":
      return "kachi";
    default: {
      const exhaustive: never = view.item.kind;
      return exhaustive;
    }
  }
}

function showsGogo(view: SpotlightView): boolean {
  if (view.type === "reviving") return true;
  return view.item.kind === "stake_active" || Boolean(view.item.project?.activeStake);
}

function pointIn(el: HTMLElement | null, fx: number, fy: number, fallback: Pt): Pt {
  if (!el) return fallback;
  const rect = el.getBoundingClientRect();
  return { x: rect.left + rect.width * fx, y: rect.top + rect.height * fy };
}

export function WallScreen({ useFixture }: { useFixture: boolean }) {
  const { wall, graph, fixtureMode, takeQueuedEvent, queueVersion } = useWallFeed(useFixture);
  const { spotlight, focusNodeId, tick } = useSpotlight(wall, graph, takeQueuedEvent, queueVersion);
  const cardRef = useRef<HTMLDivElement>(null);
  const played = useRef<string | null>(null);
  const lastOrigin = useRef<Pt | null>(null);
  const [fxReady, setFxReady] = useState(false);

  useEffect(() => {
    const arm = () => {
      paintSakugaPitch();
      if (motionAllowed()) setFxReady(true);
    };
    if (window.SakugaFX) {
      arm();
      return;
    }
    const id = window.setInterval(() => {
      if (window.SakugaFX) {
        arm();
        window.clearInterval(id);
      }
    }, 150);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    const fallback = lastOrigin.current ?? {
      x: window.innerWidth / 2,
      y: window.innerHeight / 2,
    };
    if (!spotlight) {
      if (played.current) {
        playLeave({ x: fallback.x - 200, y: fallback.y - 60 });
        played.current = null;
      }
      return;
    }
    const key = `${spotlightKey(spotlight)}:${tick}`;
    if (played.current === key) return;
    if (!sakugaReady()) return;
    const origin = pointIn(cardRef.current, 0.5, 0.42, fallback);
    const stamp = pointIn(cardRef.current, 0.9, 0.12, origin);
    const gogoAt = pointIn(cardRef.current, 0.78, 0.88, origin);
    const leaving = played.current;
    played.current = key;
    lastOrigin.current = origin;
    if (leaving) playLeave({ x: origin.x - 240, y: origin.y - 90 });
    const word = enterWord(spotlight);
    if (word) playEnter(origin, stamp, word);
    else playSoftImpact(origin);
    if (showsGogo(spotlight)) playGogo(gogoAt);
  }, [spotlight, tick, fxReady]);

  const cardKey = spotlight ? `${spotlightKey(spotlight)}:${tick}` : "empty";

  return (
    <main className="relative h-screen w-screen overflow-hidden bg-bg text-fg">
      <div className="absolute inset-0">
        <HalfbuiltGraph
          data={graph}
          dimmed
          spotlightNodeId={focusNodeId}
          className="pointer-events-none h-full w-full"
        />
      </div>
      <div className="pointer-events-none absolute inset-0 z-10 bg-[radial-gradient(ellipse_70%_58%_at_50%_46%,rgba(11,13,11,0.78)_0%,rgba(11,13,11,0.3)_54%,rgba(11,13,11,0.05)_100%)]" />
      <div className="wall-grain pointer-events-none absolute inset-0 z-10" />
      <WallHUD stats={wall.stats} fixture={fixtureMode} />
      <div className="pointer-events-none absolute inset-0 z-30 flex items-center justify-center px-16 pb-48 pt-28">
        {spotlight ? (
          <div ref={cardRef} className="w-full max-w-[880px]">
            <SpotlightCard key={cardKey} spotlight={spotlight} />
          </div>
        ) : null}
      </div>
    </main>
  );
}
