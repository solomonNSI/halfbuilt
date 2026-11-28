"use client";

import dynamic from "next/dynamic";
import { useEffect, useRef, useState } from "react";
import { SpotlightCard, type SpotlightView } from "./SpotlightCard";
import { WallHUD } from "./WallHUD";
import { motionAllowed, paintSakugaPitch, playEnter, playGogo, playLeave, playSoftImpact, sakugaReady } from "./fx";
import "./wallShow.css";
import { useSpotlight } from "./useSpotlight";
import { emptyGraph, useWallFeed } from "./useWallFeed";

const HalfbuiltGraph = dynamic(
  () => import("@/components/graph/HalfbuiltGraph").then((m) => m.HalfbuiltGraph),
  { ssr: false },
);

type Pt = { x: number; y: number };

function spotlightKey(view: SpotlightView): string {
  if (view.type === "event") return view.item.eventId;
  if (view.type === "empty") return "empty";
  if (view.type === "seed") return `seed:${view.nodeId}`;
  return `reviving:${view.login}:${view.deadlineAt}`;
}

function isQuiet(view: SpotlightView): boolean {
  return view.type === "empty" || view.type === "seed";
}

function enterWord(view: SpotlightView): "don" | "pon" | "kachi" | null {
  if (view.type !== "event") return null;
  switch (view.item.kind) {
    case "stake_active":
    case "shipped":
    case "refunded":
    case "building_together":
      return "don";
    case "join":
    case "scan_done":
    case "meetup_requested":
    case "meetup_accepted":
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
  if (view.type !== "event") return false;
  return view.item.kind === "stake_active" || Boolean(view.item.project?.activeStake);
}

function pointIn(el: HTMLElement | null, fx: number, fy: number, fallback: Pt): Pt {
  if (!el) return fallback;
  const rect = el.getBoundingClientRect();
  return { x: rect.left + rect.width * fx, y: rect.top + rect.height * fy };
}

export function WallScreen({ useFixture }: { useFixture: boolean }) {
  const { wall, graph, fixtureMode, source, takeQueuedEvent, queueVersion } = useWallFeed(useFixture);
  const { spotlight, focusNodeId, partnerFocusId, tick } = useSpotlight(
    wall,
    graph,
    takeQueuedEvent,
    queueVersion,
    source,
  );
  const seedRepos = (graph?.nodes ?? []).filter((node) => node.kind === "project" && node.isSeed).length;
  const loading = wall === null;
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
    if (isQuiet(spotlight)) {
      played.current = `${spotlightKey(spotlight)}:${tick}`;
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
    <main className="fixed inset-0 overflow-hidden bg-bg text-fg">
      <div className="absolute inset-0">
        <HalfbuiltGraph
          data={graph ?? emptyGraph}
          dimmed
          spotlightNodeId={focusNodeId}
          partnerNodeId={partnerFocusId}
          className="pointer-events-none"
        />
      </div>
      <div className="pointer-events-none absolute inset-0 z-10 bg-[radial-gradient(ellipse_70%_58%_at_50%_46%,rgba(11,13,11,0.78)_0%,rgba(11,13,11,0.3)_54%,rgba(11,13,11,0.05)_100%)]" />
      <div className="wall-grain pointer-events-none absolute inset-0 z-10" />
      <WallHUD stats={wall?.stats ?? emptyGraph.stats} loading={loading} seedRepos={seedRepos} fixture={fixtureMode}>
        {spotlight ? (
          <div ref={cardRef} className="wall-card-fit">
            <SpotlightCard key={cardKey} spotlight={spotlight} />
          </div>
        ) : null}
      </WallHUD>
    </main>
  );
}
