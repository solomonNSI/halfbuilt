import type { Stage } from "@halfbuilt/shared";
import { COLORS } from "./stageColors";

export const USER_RADIUS = 10;
const FONT = 'JetBrains, "Courier New", monospace';

export type GlyphNode = {
  kind: "user" | "project";
  label: string;
  stage: Stage | null;
  isSeed: boolean;
  reviving: boolean;
  val: number;
  x: number;
  y: number;
};

export function builtFraction(stage: Stage | null): number {
  if (stage === "idea" || stage === null) return 0.2;
  if (stage === "mvp") return 0.55;
  if (stage === "stalled") return 0.4;
  if (stage === "shipped") return 1;
  const exhaustive: never = stage;
  return exhaustive;
}

export function projectRadius(val: number): number {
  const t = Math.min(1, Math.max(0, (val - 2) / 6));
  return 5 + t * 4;
}

export const LABEL_ZOOM = 0.28;

export function glyphRadius(node: { kind: "user" | "project"; val: number }): number {
  return node.kind === "user" ? USER_RADIUS : projectRadius(node.val);
}

/** Projects stay small pies. People stay big enough that the GitHub photo reads at overview zoom. */
export function drawnRadius(node: { kind: "user" | "project"; val: number }, globalScale: number): number {
  const scale = Math.max(globalScale, 0.2);
  const minScreen = node.kind === "user" ? 18 : 7;
  return Math.max(glyphRadius(node), minScreen / scale);
}

export function hitRadius(
  node: { kind: "user" | "project"; val: number },
  globalScale: number,
  hovered: boolean,
): number {
  const scale = Math.max(globalScale, 0.2);
  return drawnRadius(node, globalScale) * (hovered ? 1.15 : 1) + 4 / scale;
}

export function nodeTooltip(node: { kind: "user" | "project"; label: string; stage: Stage | null; userId: string }, ownerLabel: string | null): string {
  if (node.kind === "user") return node.label;
  const owner = ownerLabel ?? `@${node.userId.slice(0, 8)}`;
  return `${node.label} · ${owner} · ${node.stage ?? "idea"}`;
}

function initials(label: string): string {
  const clean = label.replace(/^@/, "").replace(/[^a-z0-9]/gi, "");
  return (clean.slice(0, 2) || "?").toUpperCase();
}

function strokeRing(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number,
  globalScale: number,
  color: string,
  dashed: boolean,
) {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.lineWidth = 1.5 / globalScale;
  ctx.strokeStyle = color;
  if (dashed) ctx.setLineDash([2 / globalScale, 2.2 / globalScale]);
  ctx.stroke();
  if (dashed) ctx.setLineDash([]);
}

export function paintPitchNode(
  ctx: CanvasRenderingContext2D,
  node: GlyphNode,
  globalScale: number,
  opts: {
    alpha: number;
    hovered: boolean;
    selected: boolean;
    showLabel: boolean;
    radius?: number;
    avatar?: CanvasImageSource | null;
    now?: number;
  },
): void {
  const x = node.x;
  const y = node.y;
  const scale = Math.max(globalScale, 0.25);
  const r = opts.radius ?? drawnRadius(node, globalScale);
  const now = opts.now ?? Date.now();
  const pulse = (now % 1400) / 1400;

  ctx.save();
  ctx.globalAlpha = opts.alpha;
  if (opts.hovered) {
    ctx.translate(x, y);
    ctx.scale(1.15, 1.15);
    ctx.translate(-x, -y);
  }

  if (node.isSeed) {
    ctx.save();
    ctx.globalAlpha = opts.alpha * 0.55;
    ctx.setLineDash([1.1 / scale, 2.4 / scale]);
    ctx.lineWidth = 1 / scale;
    ctx.strokeStyle = COLORS.chalk;
    ctx.beginPath();
    ctx.arc(x, y, r + 4.5 / scale, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  if (node.reviving) {
    ctx.save();
    ctx.globalAlpha = opts.alpha * (0.18 + (1 - pulse) * 0.38);
    ctx.strokeStyle = COLORS.lime;
    ctx.lineWidth = 3.5 / scale;
    ctx.beginPath();
    ctx.arc(x, y, r + (3.5 + pulse * 6) / scale, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  if (node.kind === "user") {
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fillStyle = COLORS.shadow;
    ctx.fill();
    const avatar = opts.avatar;
    if (avatar) {
      ctx.save();
      ctx.beginPath();
      ctx.arc(x, y, Math.max(1, r - 0.75 / scale), 0, Math.PI * 2);
      ctx.clip();
      ctx.drawImage(avatar, x - r, y - r, r * 2, r * 2);
      ctx.restore();
    } else {
      const text = initials(node.label);
      ctx.fillStyle = COLORS.chalk;
      ctx.font = `500 ${Math.max(4, r * 0.62)}px ${FONT}`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(text, x, y + 0.5 / scale);
    }
    strokeRing(ctx, x, y, r, scale, COLORS.chalk, false);
  } else {
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fillStyle = COLORS.panel;
    ctx.fill();

    const stage = node.stage;
    const shipped = stage === "shipped";
    if (shipped) {
      ctx.fillStyle = COLORS.chalk;
      ctx.fill();
    } else {
      const fraction = builtFraction(stage);
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.arc(x, y, r, -Math.PI / 2, -Math.PI / 2 + fraction * Math.PI * 2);
      ctx.closePath();
      ctx.fillStyle = "rgba(240, 241, 233, 0.85)";
      ctx.fill();
    }

    if (stage === "mvp") strokeRing(ctx, x, y, r, scale, COLORS.soft, false);
    else if (stage === "stalled") strokeRing(ctx, x, y, r, scale, COLORS.dim, false);
    else if (stage === "shipped") strokeRing(ctx, x, y, r, scale, COLORS.chalk, false);
    else if (stage === "idea" || stage === null) strokeRing(ctx, x, y, r, scale, COLORS.muted, true);
    else {
      const exhaustive: never = stage;
      void exhaustive;
    }
  }

  if (node.reviving) {
    strokeRing(ctx, x, y, r + 2.4 / scale, scale, COLORS.lime, false);
  } else if (opts.selected) {
    strokeRing(ctx, x, y, r + 2.6 / scale, scale, COLORS.lime, false);
  }

  if (opts.showLabel && node.kind === "user") {
    const fontSize = 11 / scale;
    ctx.font = `500 ${fontSize}px ${FONT}`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillStyle = COLORS.muted;
    ctx.fillText(node.label, x, y + r + 11 / scale);
  }

  ctx.restore();
}

export function nearestNode<T extends { id: string; kind: "user" | "project"; val: number; label: string; x?: number; y?: number }>(
  nodes: T[],
  gx: number,
  gy: number,
  globalScale: number,
): T | null {
  let best: T | null = null;
  let bestD = Infinity;
  for (const node of nodes) {
    if (node.x == null || node.y == null) continue;
    const r = hitRadius(node, globalScale, false);
    const d2 = (gx - node.x) ** 2 + (gy - node.y) ** 2;
    if (d2 <= r * r && d2 < bestD) {
      best = node;
      bestD = d2;
    }
  }
  if (best || globalScale < LABEL_ZOOM) return best;
  for (const node of nodes) {
    if (node.kind !== "user" || node.x == null || node.y == null) continue;
    const labelY = node.y + drawnRadius(node, globalScale) + 11 / globalScale;
    const halfW = Math.max(24, node.label.length * 3.3) / globalScale;
    const halfH = 8 / globalScale;
    if (Math.abs(gx - node.x) <= halfW && Math.abs(gy - labelY) <= halfH) return node;
  }
  return null;
}

export function paintLinkLegend(ctx: CanvasRenderingContext2D, size: number, kind: "twin" | "owns") {
  const y = size / 2;
  const x0 = 3;
  const x1 = size - 3;
  ctx.save();
  ctx.lineCap = "round";
  ctx.beginPath();
  if (kind === "twin") {
    ctx.moveTo(x0, y + 4);
    ctx.quadraticCurveTo(size / 2, y - 7, x1, y + 4);
    ctx.strokeStyle = COLORS.soft;
    ctx.globalAlpha = 0.5;
    ctx.lineWidth = 1.5;
  } else {
    ctx.moveTo(x0, y);
    ctx.lineTo(x1, y);
    ctx.strokeStyle = COLORS.owns;
    ctx.globalAlpha = 1;
    ctx.lineWidth = 1.5;
  }
  ctx.stroke();
  ctx.restore();
}
