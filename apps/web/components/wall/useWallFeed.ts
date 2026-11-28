"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { GraphResponse, SpotlightItem, WallResponse } from "@halfbuilt/shared";
import { api } from "@/lib/api";
import { fixtureGraph, fixtureWall } from "./fixtures";

const WALL_MS = 3000;
const GRAPH_MS = 15000;

export function useWallFeed(useFixture: boolean) {
  const [wall, setWall] = useState<WallResponse>(fixtureWall);
  const [graph, setGraph] = useState<GraphResponse>(fixtureGraph);
  const [fixtureMode, setFixtureMode] = useState(useFixture);
  const [queueVersion, setQueueVersion] = useState(0);
  const seenEvents = useRef<Set<string> | null>(null);
  const queueRef = useRef<SpotlightItem[]>([]);

  const ingestWall = useCallback((next: WallResponse) => {
    setWall(next);
    if (seenEvents.current === null) {
      seenEvents.current = new Set(next.spotlight.map((s) => s.eventId));
      return;
    }
    const fresh: SpotlightItem[] = [];
    for (const item of next.spotlight) {
      if (!seenEvents.current.has(item.eventId)) {
        seenEvents.current.add(item.eventId);
        fresh.push(item);
      }
    }
    if (fresh.length) {
      queueRef.current = [...fresh.reverse(), ...queueRef.current];
      setQueueVersion((v) => v + 1);
    }
  }, []);

  useEffect(() => {
    if (useFixture) {
      setFixtureMode(true);
      ingestWall(fixtureWall);
      setGraph(fixtureGraph);
      return;
    }

    const loadWall = async () => {
      try {
        const data = await api.wall();
        setFixtureMode(false);
        ingestWall(data);
      } catch {
        setFixtureMode(true);
        ingestWall(fixtureWall);
      }
    };

    const loadGraph = async () => {
      try {
        const data = await api.graph();
        setGraph(data);
      } catch {
        setGraph(fixtureGraph);
      }
    };

    void loadWall();
    void loadGraph();
    const wallTimer = window.setInterval(() => void loadWall(), WALL_MS);
    const graphTimer = window.setInterval(() => void loadGraph(), GRAPH_MS);

    return () => {
      window.clearInterval(wallTimer);
      window.clearInterval(graphTimer);
    };
  }, [useFixture, ingestWall]);

  const takeQueuedEvent = useCallback((): SpotlightItem | undefined => {
    const item = queueRef.current.pop();
    if (item) setQueueVersion((v) => v + 1);
    return item;
  }, []);

  return { wall, graph, fixtureMode, takeQueuedEvent, queueVersion };
};