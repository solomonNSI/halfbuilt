import type { Stage } from "@halfbuilt/shared";

export const STAGE_FILL: Record<Stage, string> = {
  idea: "#8a8a93",
  mvp: "#c6ff3d",
  stalled: "#ff8a3d",
  shipped: "#ededed",
};

export const COLORS = {
  bg: "#0a0a0b",
  accent: "#c6ff3d",
  reviving: "#ff8a3d",
  muted: "#8a8a93",
  line: "#26262b",
  fg: "#ededed",
} as const;