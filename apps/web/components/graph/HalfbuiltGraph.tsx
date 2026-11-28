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
import { COLORS, STAGE_FILL } from "./stageColors";

export type HalfbuiltGraphHandle = {
  centerOnNode: (nodeId: string | null, durationMs?: number) => void;
};

type ForceNode = GraphNode & { x?: number; y?: number };
type ForceLink = GraphLink & { source: string | ForceNode; target: string | ForceNode };

type HalfbuiltGraphProps = {
  data: GraphResponse;
  dimmed?: boolean;
  spotlightNodeId?: string | null;
  interactive?: boolean;
  className?: string;
  onProjectClick?: (projectId: string) => void;
};

function linkEndpointId(endpoint: string | ForceNode): string {
  return typeof endpoint === "string" ? endpoint : endpoint.id;
}

export const HalfbuiltGraph = forwardRef<HalfbuiltGraphHandle, HalfbuiltGraphProps>(
  function HalfbuiltGraph(
    { data, dimmed = false, spotlightNodeId = null, interactive = false, className, onProjectClick },
    ref,
  ) {
    const fgRef = useRef<{ centerAt: (x: number, y: number, ms?: number) => void; zoom: (z: number, ms?: number) => void } | null>(null);
    const pulseRef = useRef(0);
    const [hoverNodeId, setHoverNodeId] = useState<string | null>(null);
    const avatarCache = useRef(new Map<string, HTMLImageElement>());

    useEffect(() => {
      let raf = 0;
      const tick = () => {
        pulseRef.current = (Date.now() % 2000) / 2000;
        raf = requestAnimationFrame(tick);
      };
      raf = requestAnimationFrame(tick);
      return () => cancelAnimationFrame(raf);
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
      if (spotlightNodeId) centerOnNode(spotlightNodeId, 600);
    }, [spotlightNodeId, centerOnNode]);

    const nodeCanvasObject = useCallback(
      (node: ForceNode, ctx: CanvasRenderingContext2D, globalScale: number) => {
        const pulse = pulseRef.current;
        const isSpot = node.id === spotlightNodeId;
        const baseAlpha = dimmed ? (isSpot ? 1 : 0.22) : isSpot ? 1 : 0.92;
        ctx.globalAlpha = baseAlpha;

        const r =
          node.kind === "user"
            ? 5 + node.val * 0.6
            : 4 + node.val * 0.7 + (node.reviving ? pulse * 2 : 0);

        let fill: string = COLORS.muted;
        if (node.kind === "project" && node.stage) fill = STAGE_FILL[node.stage];
        if (node.reviving) fill = COLORS.reviving;

        if (node.x == null || node.y == null) return;

        if (node.kind === "user") {
          const img = avatarCache.current.get(node.id);
          if (img?.complete && img.naturalWidth > 0) {
            ctx.save();
            ctx.beginPath();
            ctx.arc(node.x, node.y, r, 0, 2 * Math.PI);
            ctx.closePath();
            ctx.clip();
            ctx.drawImage(img, node.x - r, node.y - r, r * 2, r * 2);
            ctx.restore();
          } else {
            ctx.beginPath();
            ctx.arc(node.x, node.y, r, 0, 2 * Math.PI);
            ctx.fillStyle = COLORS.line;
            ctx.fill();
          }
        } else {
          ctx.beginPath();
          ctx.arc(node.x, node.y, r, 0, 2 * Math.PI);
          ctx.fillStyle = fill;
          ctx.fill();
          if (node.reviving) {
            ctx.strokeStyle = COLORS.reviving;
            ctx.lineWidth = 2 / globalScale;
            ctx.globalAlpha = baseAlpha * (0.35 + pulse * 0.65);
            ctx.stroke();
          }
        }

        if (node.isSeed) {
          ctx.setLineDash([3 / globalScale, 3 / globalScale]);
          ctx.strokeStyle = COLORS.accent;
          ctx.lineWidth = 1.2 / globalScale;
          ctx.globalAlpha = baseAlpha * 0.9;
          ctx.beginPath();
          ctx.arc(node.x, node.y, r + 3 / globalScale, 0, 2 * Math.PI);
          ctx.stroke();
          ctx.setLineDash([]);
        }

        if (interactive && (node.id === hoverNodeId || isSpot)) {
          const fontSize = Math.max(10 / globalScale, 3);
          ctx.font = `${fontSize}px sans-serif`;
          ctx.fillStyle = COLORS.fg;
          ctx.globalAlpha = baseAlpha;
          ctx.textAlign = "center";
          ctx.fillText(node.label, node.x, node.y + r + fontSize);
        }

        ctx.globalAlpha = 1;
      },
      [dimmed, hoverNodeId, interactive, spotlightNodeId],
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
        ctx.globalAlpha = dimmed ? (spot && twin ? 0.45 : 0.08) : twin ? 0.35 : 0.15;
        ctx.strokeStyle = twin ? COLORS.accent : COLORS.line;
        ctx.lineWidth = twin ? 1.2 / globalScale : 0.6 / globalScale;
        ctx.beginPath();
        ctx.moveTo(src.x, src.y);
        ctx.lineTo(tgt.x, tgt.y);
        ctx.stroke();

        if (twin && link.label && spot) {
          const mx = (src.x + tgt.x) / 2;
          const my = (src.y + tgt.y) / 2;
          const fontSize = Math.max(11 / globalScale, 3.5);
          ctx.font = `600 ${fontSize}px sans-serif`;
          ctx.fillStyle = COLORS.accent;
          ctx.globalAlpha = dimmed ? 0.85 : 0.95;
          ctx.textAlign = "center";
          ctx.fillText(link.label, mx, my - 4 / globalScale);
        }
        ctx.globalAlpha = 1;
      },
      [dimmed, graphData.nodes, spotlightNodeId],
    );

    return (
      <div className={className ?? "h-full w-full"}>
        <ForceGraph2D
          ref={fgRef as never}
          graphData={graphData as { nodes: ForceNode[]; links: ForceLink[] }}
          backgroundColor={COLORS.bg}
          nodeRelSize={1}
          autoPauseRedraw={false}
          nodeCanvasObject={nodeCanvasObject}
          nodePointerAreaPaint={(node, color, ctx) => {
            const n = node as ForceNode;
            if (n.x == null || n.y == null) return;
            const r = n.kind === "user" ? 8 : 10;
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
          onNodeClick={(node) => {
            const n = node as GraphNode;
            if (n.kind === "project" && n.projectId && onProjectClick) onProjectClick(n.projectId);
          }}
          onNodeHover={(node) => {
            if (!interactive) return;
            const n = node as GraphNode | null;
            setHoverNodeId(n?.id ?? null);
            document.body.style.cursor = n ? "pointer" : "default";
          }}
        />
      </div>
    );
  },
);