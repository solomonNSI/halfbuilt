import type { Stage } from "@halfbuilt/shared";

export const STAGE_FILL: Record<Stage, string> = {
  idea: "transparent",
  mvp: "#849859",
  stalled: "#4f5a43",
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
  owns: "#2a2f25",
  track: "#444a3c",
  shadow: "#1b2016",
  ink: "#0b0d0b",
} as const;
