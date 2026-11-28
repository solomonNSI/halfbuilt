import type { Stage } from "@halfbuilt/shared";

export const STAGE_FILL: Record<Stage, string> = {
  idea: "#4f5a43",
  mvp: "#637052",
  stalled: "#444a3c",
  shipped: "#f0f1e9",
};

export const COLORS = {
  bg: "#0b0d0b",
  panel: "#12150f",
  chalk: "#f0f1e9",
  muted: "#a2a69a",
  lime: "#c3fa36",
  soft: "#849859",
  dim: "#4f5a43",
  dimLite: "#637052",
  line: "#34382f",
  track: "#444a3c",
  shadow: "#1b2016",
  ink: "#0b0d0b",
} as const;
