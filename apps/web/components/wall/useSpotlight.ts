"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { GraphNode, GraphResponse, SpotlightItem, WallResponse } from "@halfbuilt/shared";
import { SEED_GITHUB_LOGIN } from "@halfbuilt/shared";
import type { SpotlightView } from "./SpotlightCard";
import type { FeedSource } from "./useWallFeed";

const SPOTLIGHT_MS = 10_000;

function graphNodeId(item: SpotlightItem): string {
  if (item.project?.id) return `p:${item.project.id}`;
  return `u:${item.user.id}`;
}

function partnerNodeId(item: SpotlightItem): string | null {
  switch (item.kind) {
    case "meetup_requested":
    case "meetup_accepted":
    case "building_together":
      return item.meetup ? `p:${item.meetup.partnerProject.id}` : null;
    case "join":
    case "scan_done":
    case "stake_active":
    case "shipped":
    case "refunded":
    case "missed":
      return null;
    default: {
      const exhaustive: never = item.kind;
      return exhaustive;
    }
  }
}

function twinLabelsForProject(graph: GraphResponse | null, projectId: string): string[] {
  if (!graph) return [];
  const pid = `p:${projectId}`;
  return graph.links
    .filter((l) => l.kind === "twin" && (l.source === pid || l.target === pid))
    .map((l) => l.label)
    .filter((l): l is string => Boolean(l));
}

function seedProjects(graph: GraphResponse | null): GraphNode[] {
  if (!graph) return [];
  return graph.nodes.filter((node) => node.kind === "project" && node.isSeed);
}

function ownerLogin(graph: GraphResponse | null, userId: string): string {
  const owner = graph?.nodes.find((node) => node.kind === "user" && node.userId === userId);
  const label = owner?.label.replace(/^@/, "").trim();
  return label || SEED_GITHUB_LOGIN;
}

export function useSpotlight(
  wall: WallResponse | null,
  graph: GraphResponse | null,
  takeQueuedEvent: () => SpotlightItem | undefined,
  queueVersion: number,
  source: FeedSource,
) {
  const [spotlight, setSpotlight] = useState<SpotlightView | null>(null);
  const [focusNodeId, setFocusNodeId] = useState<string | null>(null);
  const [partnerFocusId, setPartnerFocusId] = useState<string | null>(null);
  const [tick, setTick] = useState(0);
  const idleRevIdx = useRef(0);
  const idleRandomIdx = useRef(0);
  const sourceRef = useRef<FeedSource | null>(null);
  const showNewest = useRef(true);

  const idleReviving = useMemo(() => wall?.reviving ?? [], [wall]);
  const recentEvents = useMemo(
    () => wall?.spotlight.filter((s) => s.project) ?? [],
    [wall],
  );

  useEffect(() => {
    if (!wall) {
      setSpotlight(null);
      setFocusNodeId(null);
      setPartnerFocusId(null);
      return;
    }

    if (sourceRef.current !== source) {
      sourceRef.current = source;
      idleRevIdx.current = 0;
      idleRandomIdx.current = 0;
      showNewest.current = true;
    }

    let cancelled = false;
    let timer: number | undefined;

    const show = (view: SpotlightView, nodeId: string | null, partnerId: string | null = null) => {
      if (cancelled) return;
      setTick((n) => n + 1);
      setSpotlight(view);
      setFocusNodeId(nodeId);
      setPartnerFocusId(partnerId);
      window.clearTimeout(timer);
      timer = window.setTimeout(() => {
        if (!cancelled) scheduleNext();
      }, SPOTLIGHT_MS);
    };

    const scheduleNext = () => {
      if (cancelled) return;
      const ev = takeQueuedEvent();
      if (ev) {
        show({ type: "event", item: ev }, graphNodeId(ev), partnerNodeId(ev));
        return;
      }

      if (showNewest.current) {
        showNewest.current = false;
        const newest = wall.spotlight[0];
        if (newest) {
          idleRandomIdx.current = 1;
          show({ type: "event", item: newest }, graphNodeId(newest), partnerNodeId(newest));
          return;
        }
      }

      if (idleReviving.length) {
        const row = idleReviving[idleRevIdx.current % idleReviving.length]!;
        idleRevIdx.current += 1;
        show(
          {
            type: "reviving",
            login: row.user.login,
            avatarUrl: row.user.avatarUrl,
            title: row.project.title,
            stage: row.project.stage,
            oneLiner: row.project.oneLiner,
            twinLabels: twinLabelsForProject(graph, row.project.id),
            deadlineAt: row.stake.deadlineAt,
            isSeed: row.user.isSeed || row.project.isSeed,
          },
          `p:${row.project.id}`,
        );
        return;
      }

      const roomEmpty = wall.stats.realBuilders === 0 && wall.spotlight.length === 0 && idleReviving.length === 0;
      if (roomEmpty) {
        const seeds = seedProjects(graph);
        const slots = seeds.length + 1;
        const step = idleRevIdx.current % slots;
        idleRevIdx.current += 1;
        if (step === 0 || seeds.length === 0) {
          show({ type: "empty" }, null);
          return;
        }
        const seed = seeds[step - 1]!;
        show(
          {
            type: "seed",
            login: ownerLogin(graph, seed.userId),
            avatarUrl: null,
            title: seed.label,
            stage: seed.stage,
            oneLiner: seed.oneLiner,
            nodeId: seed.id,
          },
          seed.id,
        );
        return;
      }

      if (recentEvents.length) {
        const item = recentEvents[idleRandomIdx.current % recentEvents.length]!;
        idleRandomIdx.current = (idleRandomIdx.current + 7) % recentEvents.length;
        show({ type: "event", item }, graphNodeId(item), partnerNodeId(item));
        return;
      }

      timer = window.setTimeout(scheduleNext, SPOTLIGHT_MS);
    };

    scheduleNext();

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [graph, source, takeQueuedEvent, queueVersion, idleReviving, recentEvents, wall]);

  return { spotlight, focusNodeId, partnerFocusId, tick };
}
