"use client";

import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import type { GraphResponse } from "@halfbuilt/shared";
import { api } from "@/lib/api";
import { fixtureGraph } from "@/components/wall/fixtures";
import "@/components/wall/wallShow.css";

const HalfbuiltGraph = dynamic(
  () => import("@/components/graph/HalfbuiltGraph").then((m) => m.HalfbuiltGraph),
  { ssr: false },
);

export function GraphScreen({ useFixture }: { useFixture: boolean }) {
  const router = useRouter();
  const [graph, setGraph] = useState<GraphResponse>(fixtureGraph);
  const [fixtureMode, setFixtureMode] = useState(useFixture);

  useEffect(() => {
    if (useFixture) {
      setGraph(fixtureGraph);
      setFixtureMode(true);
      return;
    }

    let timer: number | undefined;
    const load = async () => {
      try {
        const data = await api.graph();
        setGraph(data);
        setFixtureMode(false);
      } catch {
        setGraph(fixtureGraph);
        setFixtureMode(true);
      }
    };
    void load();
    timer = window.setInterval(() => void load(), 15_000);
    return () => window.clearInterval(timer);
  }, [useFixture]);

  return (
    <main className="relative h-screen w-screen overflow-hidden bg-bg text-fg">
      <div className="wall-grain pointer-events-none absolute inset-0 z-10" />
      {fixtureMode ? (
        <div className="absolute left-6 top-6 z-20 border border-line bg-panel shadow-[6px_6px_0_#1b2016]">
          <div className="flex items-center gap-3 px-4 py-2">
            <span className="size-2.5 bg-accent" aria-hidden />
            <span className="font-mono text-lg lowercase text-fg">graph.fixture</span>
            <span className="font-mono text-sm uppercase tracking-[0.18em] text-muted">DEMO</span>
          </div>
        </div>
      ) : null}
      <HalfbuiltGraph
        data={graph}
        interactive
        className="h-full w-full"
        onProjectClick={(projectId) => router.push(`/p/${projectId}`)}
      />
    </main>
  );
}
