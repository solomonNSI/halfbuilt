"use client";

import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import type { GraphResponse } from "@halfbuilt/shared";
import { api } from "@/lib/api";
import { fixtureGraph } from "@/components/wall/fixtures";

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
    <main className="relative h-screen w-screen overflow-hidden bg-bg">
      {fixtureMode ? (
        <span className="absolute left-4 top-4 z-10 rounded border border-accent/40 bg-panel px-3 py-1 text-xs font-medium uppercase tracking-wider text-accent">
          fixture data
        </span>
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