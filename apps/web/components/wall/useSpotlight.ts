"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { GraphResponse, SpotlightItem, WallResponse } from "@halfbuilt/shared";
import type { SpotlightView } from "./SpotlightCard";

const SPOTLIGHT_MS = 10_000;

function graphNodeId(item: SpotlightItem): string {
  if (item.project?.id) return `p:${item.project.id}`;
  return `u:${item.user.id}`;
}

function twinLabelsForProject(graph: GraphResponse, projectId: string): string[] {
  const pid = `p:${projectId}`;
  return graph.links
    .filter((l) => l.kind === "twin" && (l.source === pid || l.target === pid))
    .map((l) => l.label)
    .filter((l): l is string => Boolean(l));
}

export function useSpotlight(
  wall: WallResponse,
  graph: GraphResponse,
  takeQueuedEvent: () => SpotlightItem | undefined,
  queueVersion: number,
) {
  const [spotlight, setSpotlight] = useState<SpotlightView | null>(null);
  const [focusNodeId, setFocusNodeId] = useState<string | null>(null);
  const [tick, setTick] = useState(0);
  const idleRevIdx = useRef(0);
  const idleRandomIdx = useRef(0);

  const idleReviving = useMemo(() => wall.reviving, [wall.reviving]);
  const recentEvents = useMemo(
    () => wall.spotlight.filter((s) => s.project),
    [wall.spotlight],
  );

  useEffect(() => {
    let cancelled = false;
    let timer: number | undefined;

    const show = (view: SpotlightView, nodeId: string | null) => {
      if (cancelled) return;
      setTick((n) => n + 1);
      setSpotlight(view);
      setFocusNodeId(nodeId);
      window.clearTimeout(timer);
      timer = window.setTimeout(() => {
        if (!cancelled) scheduleNext();
      }, SPOTLIGHT_MS);
    };

    const scheduleNext = () => {
      if (cancelled) return;
      const ev = takeQueuedEvent();
      if (ev) {
        show({ type: "event", item: ev }, graphNodeId(ev));
        return;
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

      if (recentEvents.length) {
        const item = recentEvents[idleRandomIdx.current % recentEvents.length]!;
        idleRandomIdx.current = (idleRandomIdx.current + 7) % recentEvents.length;
        show({ type: "event", item }, graphNodeId(item));
        return;
      }

      timer = window.setTimeout(scheduleNext, SPOTLIGHT_MS);
    };

    scheduleNext();

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [graph, takeQueuedEvent, queueVersion, idleReviving, recentEvents]);

  return { spotlight, focusNodeId, tick };
}
