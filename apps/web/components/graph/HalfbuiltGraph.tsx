"use client";

import {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
} from "react";
import type { GraphLink, GraphNode, GraphResponse } from "@halfbuilt/shared";
import ForceGraph2D from "react-force-graph-2d";
import { playPon } from "@/components/wall/fx";
import { COLORS } from "./stageColors";

export type HalfbuiltGraphHandle = {
  centerOnNode: (nodeId: string | null, durationMs?: number) => void;
};

type ForceNode = GraphNode & { x?: number; y?: number };
type ForceLink = GraphLink & { source: string | ForceNode; target: string | ForceNode };

type GraphApi = {
  centerAt: (x: number, y: number, ms?: number) => void;
  zoom: (z: number, ms?: number) => void;
};

type HalfbuiltGraphProps = {
  data: GraphResponse;
  dimmed?: boolean;
  spotlightNodeId?: string | null;
  partnerNodeId?: string | null;
  interactive?: boolean;
  className?: string;
  onProjectClick?: (projectId: string) => void;
  onNodeSelect?: (node: GraphNode) => void;
};

const FONT = 'JetBrains, "Courier New", monospace';

function linkEndpointId(endpoint: string | ForceNode): string {
  return typeof endpoint === "string" ? endpoint : endpoint.id;
}

function paintPlain(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  globalScale: number,
  screenPx: number,
  color: string,
  align: "left" | "center",
) {
  const fontSize = screenPx / globalScale;
  ctx.font = `500 ${fontSize}px ${FONT}`;
  ctx.textAlign = align;
  ctx.textBaseline = "middle";
  ctx.fillStyle = color;
  ctx.fillText(text, x, y);
}

function paintStageDiamond(
  ctx: CanvasRenderingContext2D,
  node: ForceNode,
  r: number,
  globalScale: number,
) {
  if (node.x == null || node.y == null) return;
  traceDiamond(ctx, node.x, node.y, r);
  ctx.lineWidth = 1.6 / globalScale;
  const stage = node.stage;
  if (stage === null || stage === "idea") {
    ctx.strokeStyle = COLORS.chalk;
    ctx.stroke();
    return;
  }
  if (stage === "mvp") {
    ctx.fillStyle = COLORS.soft;
    ctx.fill();
    ctx.strokeStyle = COLORS.soft;
    ctx.stroke();
    return;
  }
  if (stage === "stalled") {
    ctx.fillStyle = COLORS.dim;
    ctx.fill();
    ctx.setLineDash([3.5 / globalScale, 2.5 / globalScale]);
    ctx.strokeStyle = COLORS.chalk;
    ctx.stroke();
    ctx.setLineDash([]);
    return;
  }
  if (stage === "shipped") {
    ctx.fillStyle = COLORS.chalk;
    ctx.fill();
    ctx.strokeStyle = COLORS.line;
    ctx.stroke();
    return;
  }
  const exhaustive: never = stage;
  return exhaustive;
}

function traceDiamond(ctx: CanvasRenderingContext2D, x: number, y: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x, y - r);
  ctx.lineTo(x + r * 0.86, y);
  ctx.lineTo(x, y + r);
  ctx.lineTo(x - r * 0.86, y);
  ctx.closePath();
}

function paintChip(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  globalScale: number,
  screenPx: number,
) {
  const fontSize = screenPx / globalScale;
  const label = text.toUpperCase();
  ctx.font = `small-caps 500 ${fontSize}px ${FONT}`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  const width = ctx.measureText(label).width;
  const padX = 10 / globalScale;
  const padY = 6 / globalScale;
  const boxW = width + padX * 2;
  const boxH = fontSize + padY * 2;
  const left = x - boxW / 2;
  const top = y - boxH / 2;
  const shift = 3 / globalScale;
  ctx.fillStyle = COLORS.shadow;
  ctx.fillRect(left + shift, top + shift, boxW, boxH);
  ctx.fillStyle = COLORS.panel;
  ctx.fillRect(left, top, boxW, boxH);
  ctx.strokeStyle = COLORS.line;
  ctx.lineWidth = 1 / globalScale;
  ctx.strokeRect(left, top, boxW, boxH);
  ctx.fillStyle = COLORS.chalk;
  ctx.fillText(label, x, y);
}

export const HalfbuiltGraph = forwardRef<HalfbuiltGraphHandle, HalfbuiltGraphProps>(
  function HalfbuiltGraph(
    {
      data,
      dimmed = false,
      spotlightNodeId = null,
      partnerNodeId = null,
      interactive = false,
      className,
      onProjectClick,
      onNodeSelect,
    },
    ref,
  ) {
    const fgRef = useRef<GraphApi | null>(null);
    const boxRef = useRef<HTMLDivElement>(null);
    const [hoverNodeId, setHoverNodeId] = useState<string | null>(null);
    const [hoverLinkId, setHoverLinkId] = useState<string | null>(null);
    const [size, setSize] = useState({ width: 0, height: 0 });
    const avatarCache = useRef(new Map<string, HTMLImageElement>());

    useEffect(() => {
      const el = boxRef.current;
      if (!el) return;
      const apply = (width: number, height: number) => {
        const next = {
          width: Math.max(1, Math.round(width)),
          height: Math.max(1, Math.round(height)),
        };
        setSize((prev) => (prev.width === next.width && prev.height === next.height ? prev : next));
      };
      const measure = () => {
        const rect = el.getBoundingClientRect();
        apply(rect.width || window.innerWidth, rect.height || window.innerHeight);
      };
      measure();
      const observer = new ResizeObserver(measure);
      observer.observe(el);
      window.addEventListener("resize", measure);
      return () => {
        observer.disconnect();
        window.removeEventListener("resize", measure);
      };
    }, []);

    useEffect(() => {
      for (const node of data.nodes) {
        if (node.kind !== "user" || !node.avatarUrl || avatarCache.current.has(node.id)) continue;
        const img = new Image();
        img.crossOrigin = "anonymous";
        img.src = node.avatarUrl;
        avatarCache.current.set(node.id, img);
      }
    }, [data.nodes]);

    const graphData = useMemo(
      () => ({
        nodes: data.nodes.map((n) => ({ ...n })),
        links: data.links.map((l) => ({ ...l })),
      }),
      [data],
    );

    const liveNodes = useRef(graphData.nodes);
    liveNodes.current = graphData.nodes;

    const centerOnNode = useCallback((nodeId: string | null, durationMs = 800) => {
      if (!nodeId || !fgRef.current) return;
      // force-graph mutates these node objects in place with simulated x/y.
      const target = (graphData.nodes as ForceNode[]).find((n) => n.id === nodeId);
      if (target?.x == null || target?.y == null) return;
      fgRef.current.centerAt(target.x, target.y, durationMs);
      fgRef.current.zoom(dimmed ? 2.2 : 2.8, durationMs);
    }, [dimmed, graphData]);

    useImperativeHandle(ref, () => ({ centerOnNode }), [centerOnNode]);

    useEffect(() => {
      if (!spotlightNodeId) return;
      let tries = 0;
      let raf = 0;
      const attempt = () => {
        tries += 1;
        // force-graph writes x/y onto the objects passed in as graphData, not the source array.
        const target = (liveNodes.current as ForceNode[]).find((n) => n.id === spotlightNodeId);
        const partner = partnerNodeId
          ? (liveNodes.current as ForceNode[]).find((n) => n.id === partnerNodeId)
          : undefined;
        if (tries > 16 && target?.x != null && target.y != null && fgRef.current) {
          if (partner?.x != null && partner.y != null) {
            fgRef.current.centerAt((target.x + partner.x) / 2, (target.y + partner.y) / 2, 700);
            fgRef.current.zoom(dimmed ? 1.55 : 1.9, 700);
          } else {
            fgRef.current.centerAt(target.x, target.y, 700);
            fgRef.current.zoom(dimmed ? 2.2 : 2.8, 700);
          }
          return;
        }
        if (tries < 150) raf = requestAnimationFrame(attempt);
      };
      raf = requestAnimationFrame(attempt);
      return () => cancelAnimationFrame(raf);
    }, [spotlightNodeId, partnerNodeId, dimmed]);

    const nodeCanvasObject = useCallback(
      (node: ForceNode, ctx: CanvasRenderingContext2D, globalScale: number) => {
        if (node.x == null || node.y == null) return;
        const pulse = (Date.now() % 1400) / 1400;
        const isSpot = node.id === spotlightNodeId || node.id === partnerNodeId;
        const picked = Boolean(spotlightNodeId);
        const baseAlpha = dimmed ? (isSpot ? 1 : 0.8) : picked ? (isSpot ? 1 : 0.28) : 1;
        const r =
          (node.kind === "user" ? 8 + node.val * 1.05 : 10 + node.val * 1.15 + (node.reviving ? pulse * 1.6 : 0)) *
          (isSpot ? 1.28 : 1);

        ctx.save();
        ctx.globalAlpha = baseAlpha;

        if (node.id === spotlightNodeId && partnerNodeId) {
          const other = (graphData.nodes as ForceNode[]).find((n) => n.id === partnerNodeId);
          if (other?.x != null && other.y != null) {
            ctx.save();
            ctx.globalAlpha = 1;
            ctx.strokeStyle = COLORS.lime;
            ctx.lineWidth = 3.5 / globalScale;
            ctx.lineCap = "round";
            ctx.beginPath();
            ctx.moveTo(node.x, node.y);
            ctx.lineTo(other.x, other.y);
            ctx.stroke();
            ctx.restore();
          }
        }

        const hot = isSpot;
        const fill: string = hot ? COLORS.lime : COLORS.dim;
        const stroke = hot ? COLORS.ink : COLORS.dimLite;

        if (node.kind === "user") {
          ctx.beginPath();
          ctx.arc(node.x, node.y, r, 0, 2 * Math.PI);
          ctx.fillStyle = fill;
          ctx.fill();
          const img = avatarCache.current.get(node.id);
          if (img?.complete && img.naturalWidth > 0) {
            ctx.save();
            ctx.beginPath();
            ctx.arc(node.x, node.y, Math.max(1, r - 1.2 / globalScale), 0, 2 * Math.PI);
            ctx.clip();
            ctx.drawImage(img, node.x - r, node.y - r, r * 2, r * 2);
            ctx.restore();
          }
          ctx.beginPath();
          ctx.arc(node.x, node.y, r, 0, 2 * Math.PI);
          ctx.lineWidth = (hot ? 2 : 1.25) / globalScale;
          ctx.strokeStyle = stroke;
          ctx.stroke();
        } else if (hot) {
          traceDiamond(ctx, node.x, node.y, r);
          ctx.fillStyle = COLORS.lime;
          ctx.fill();
          ctx.lineWidth = 2 / globalScale;
          ctx.strokeStyle = COLORS.ink;
          ctx.stroke();
        } else {
          paintStageDiamond(ctx, node, r, globalScale);
        }

        if (node.reviving) {
          ctx.beginPath();
          ctx.arc(node.x, node.y, r + (8 + pulse * 10) / globalScale, 0, 2 * Math.PI);
          ctx.strokeStyle = !dimmed || isSpot ? COLORS.lime : COLORS.muted;
          ctx.globalAlpha = baseAlpha * (0.35 + (1 - pulse) * 0.65);
          ctx.lineWidth = 2 / globalScale;
          ctx.stroke();
        }

        if (node.isSeed) {
          ctx.setLineDash([5 / globalScale, 4 / globalScale]);
          ctx.strokeStyle = COLORS.chalk;
          ctx.lineWidth = 1.25 / globalScale;
          ctx.globalAlpha = baseAlpha;
          ctx.beginPath();
          ctx.arc(node.x, node.y, r + 8 / globalScale, 0, 2 * Math.PI);
          ctx.stroke();
          ctx.setLineDash([]);
        }

        if (interactive && node.x != null && node.y != null) {
          const hovered = node.id === hoverNodeId;
          if (node.kind === "user") {
            paintPlain(ctx, node.label, node.x + r + 6 / globalScale, node.y, globalScale, 12, COLORS.muted, "left");
          }
          if (node.kind === "project" && (globalScale > 1.6 || isSpot || hovered)) {
            paintPlain(ctx, node.label, node.x, node.y + r + 8 / globalScale, globalScale, 14, COLORS.chalk, "center");
          }
        }

        ctx.restore();
      },
      [dimmed, graphData.nodes, hoverNodeId, interactive, partnerNodeId, spotlightNodeId],
    );

    const linkCanvasObject = useCallback(
      (link: ForceLink, ctx: CanvasRenderingContext2D, globalScale: number) => {
        const sid = linkEndpointId(link.source);
        const tid = linkEndpointId(link.target);
        const spot = spotlightNodeId === sid || spotlightNodeId === tid;
        const src: ForceNode | undefined =
          typeof link.source === "object"
            ? link.source
            : (graphData.nodes.find((n) => n.id === link.source) as ForceNode | undefined);
        const tgt: ForceNode | undefined =
          typeof link.target === "object"
            ? link.target
            : (graphData.nodes.find((n) => n.id === link.target) as ForceNode | undefined);
        if (src?.x == null || src.y == null || tgt?.x == null || tgt.y == null) return;

        const twin = link.kind === "twin";
        const picked = Boolean(spotlightNodeId);
        ctx.save();
        ctx.globalAlpha = dimmed ? (spot ? 0.95 : 0.55) : spot ? 1 : picked ? 0.18 : twin ? 0.7 : 0.45;
        ctx.strokeStyle = spot ? COLORS.lime : twin && !dimmed ? COLORS.soft : COLORS.line;
        ctx.lineWidth = (spot ? 2.2 : twin ? 1.4 : 1) / globalScale;
        ctx.lineCap = "round";
        ctx.beginPath();
        ctx.moveTo(src.x, src.y);
        ctx.lineTo(tgt.x, tgt.y);
        ctx.stroke();

        const showTwin =
          twin &&
          link.label &&
          (dimmed ? spot : spot || link.id === hoverLinkId || sid === hoverNodeId || tid === hoverNodeId);
        if (showTwin && link.label) {
          const mx = (src.x + tgt.x) / 2;
          const my = (src.y + tgt.y) / 2;
          ctx.globalAlpha = 1;
          paintChip(ctx, link.label, mx, my - 16 / globalScale, globalScale, dimmed ? 28 : 20);
        }
        ctx.restore();
      },
      [dimmed, graphData.nodes, hoverLinkId, hoverNodeId, spotlightNodeId],
    );

    return (
      <div ref={boxRef} className={`absolute inset-0 ${className ?? ""}`}>
        {size.width > 0 && size.height > 0 ? (
        <ForceGraph2D
          ref={fgRef as never}
          width={size.width}
          height={size.height}
          graphData={graphData as { nodes: ForceNode[]; links: ForceLink[] }}
          backgroundColor={COLORS.bg}
          nodeRelSize={1}
          autoPauseRedraw={false}
          nodeCanvasObject={nodeCanvasObject}
          nodeCanvasObjectMode={() => "replace"}
          nodePointerAreaPaint={(node, color, ctx) => {
            const n = node as ForceNode;
            if (n.x == null || n.y == null) return;
            const r = n.kind === "user" ? 16 : 18;
            ctx.fillStyle = color;
            ctx.beginPath();
            ctx.arc(n.x, n.y, r, 0, 2 * Math.PI);
            ctx.fill();
          }}
          linkCanvasObject={linkCanvasObject}
          linkCanvasObjectMode={() => "replace"}
          enableNodeDrag={interactive}
          enableZoomInteraction={interactive}
          enablePanInteraction={interactive}
          cooldownTicks={dimmed ? 40 : 80}
          onNodeClick={(node, event) => {
            const n = node as GraphNode;
            if (interactive) playPon({ x: event.clientX, y: event.clientY }, "small");
            if (onNodeSelect) onNodeSelect(n);
            else if (n.kind === "project" && n.projectId && onProjectClick) onProjectClick(n.projectId);
          }}
          onLinkHover={(link) => {
            if (!interactive) return;
            const id = link && typeof link === "object" && "id" in link ? String(link.id) : null;
            setHoverLinkId(id);
          }}
          onNodeHover={(node) => {
            if (!interactive) return;
            const n = node as GraphNode | null;
            setHoverNodeId(n?.id ?? null);
            document.body.style.cursor = n ? "pointer" : "default";
          }}
        />
        ) : null}
      </div>
    );
  },
);
