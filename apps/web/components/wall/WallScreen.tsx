"use client";

import dynamic from "next/dynamic";
import { SpotlightCard } from "./SpotlightCard";
import { WallHUD } from "./WallHUD";
import { useSpotlight } from "./useSpotlight";
import { useWallFeed } from "./useWallFeed";

const HalfbuiltGraph = dynamic(
  () => import("@/components/graph/HalfbuiltGraph").then((m) => m.HalfbuiltGraph),
  { ssr: false },
);

export function WallScreen({ useFixture }: { useFixture: boolean }) {
  const { wall, graph, fixtureMode, takeQueuedEvent, queueVersion } = useWallFeed(useFixture);
  const { spotlight, focusNodeId } = useSpotlight(wall, graph, takeQueuedEvent, queueVersion);

  return (
    <main className="relative h-screen w-screen overflow-hidden bg-bg">
      <div className="absolute inset-0 opacity-100">
        <HalfbuiltGraph
          data={graph}
          dimmed
          spotlightNodeId={focusNodeId}
          className="h-full w-full"
        />
      </div>
      <div className="pointer-events-none absolute inset-0 bg-bg/55" />
      <WallHUD stats={wall.stats} fixture={fixtureMode} />
      <div className="pointer-events-none absolute inset-0 z-30 flex items-center justify-center px-10 py-28">
        {spotlight ? <SpotlightCard spotlight={spotlight} /> : null}
      </div>
    </main>
  );
}