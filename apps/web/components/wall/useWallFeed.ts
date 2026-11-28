"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { GraphResponse, SpotlightItem, WallResponse, WallStats } from "@halfbuilt/shared";
import { api } from "@/lib/api";
import { fixtureGraph, fixtureWall } from "./fixtures";

const WALL_MS = 3000;
const GRAPH_MS = 15000;

const EMPTY_STATS: WallStats = {
  realBuilders: 0,
  seedBuilders: 0,
  projects: 0,
  reviving: 0,
  shipped: 0,
  potCents: 0,
  meetups: 0,
  buildingTogether: 0,
};

export const emptyGraph: GraphResponse = { nodes: [], links: [], stats: EMPTY_STATS };

export type FeedSource = "loading" | "live" | "fixture";

export function useWallFeed(useFixture: boolean) {
  const [wall, setWall] = useState<WallResponse | null>(useFixture ? fixtureWall : null);
  const [graph, setGraph] = useState<GraphResponse | null>(useFixture ? fixtureGraph : null);
  const [fixtureMode, setFixtureMode] = useState(useFixture);
  const [source, setSource] = useState<FeedSource>(useFixture ? "fixture" : "loading");
  const [queueVersion, setQueueVersion] = useState(0);
  const seenEvents = useRef<Set<string> | null>(null);
  const queueRef = useRef<SpotlightItem[]>([]);
  const wallFails = useRef(0);
  const graphFails = useRef(0);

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
    seenEvents.current = null;
    queueRef.current = [];
    wallFails.current = 0;
    graphFails.current = 0;

    if (useFixture) {
      setFixtureMode(true);
      setSource("fixture");
      ingestWall(fixtureWall);
      setGraph(fixtureGraph);
      return;
    }

    setWall(null);
    setGraph(null);
    setFixtureMode(false);
    setSource("loading");

    const loadWall = async () => {
      try {
        const data = await api.wall();
        wallFails.current = 0;
        setFixtureMode(false);
        setSource("live");
        ingestWall(data);
      } catch {
        wallFails.current += 1;
        if (wallFails.current >= 2) {
          seenEvents.current = null;
          queueRef.current = [];
          setFixtureMode(true);
          setSource("fixture");
          ingestWall(fixtureWall);
        }
      }
    };

    const loadGraph = async () => {
      try {
        const data = await api.graph();
        graphFails.current = 0;
        setGraph(data);
      } catch {
        graphFails.current += 1;
        if (graphFails.current >= 2) setGraph(fixtureGraph);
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

  return { wall, graph, fixtureMode, source, takeQueuedEvent, queueVersion };
}
