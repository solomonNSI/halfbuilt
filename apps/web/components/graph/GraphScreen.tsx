"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import type { GraphLink, GraphNode, GraphResponse, Stage, UserPublic } from "@halfbuilt/shared";
import { planCovers } from "@halfbuilt/shared";
import { TopNav } from "@/components/ui/TopNav";
import { api } from "@/lib/api";
import { fixtureGraph } from "@/components/wall/fixtures";
import { paintLinkLegend, paintPitchNode } from "./glyphs";

const HalfbuiltGraph = dynamic(
  () => import("@/components/graph/HalfbuiltGraph").then((m) => m.HalfbuiltGraph),
  { ssr: false },
);

const DISPLAY =
  "font-[family-name:var(--font-display)] font-black uppercase leading-[0.9] tracking-[-0.03em]";

export function GraphScreen({ useFixture }: { useFixture: boolean }) {
  const [graph, setGraph] = useState<GraphResponse>(fixtureGraph);
  const [fixtureMode, setFixtureMode] = useState(useFixture);
  const [viewer, setViewer] = useState<UserPublic | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [miss, setMiss] = useState(false);
  const [legendOpen, setLegendOpen] = useState(false);
  const didAuto = useRef(false);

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

  useEffect(() => {
    if (useFixture) return;
    let cancelled = false;
    api
      .me()
      .then((me) => {
        if (!cancelled) setViewer(me.user);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [useFixture]);

  useEffect(() => {
    if (!viewer || didAuto.current) return;
    const id = `u:${viewer.id}`;
    if (!graph.nodes.some((n) => n.id === id)) return;
    didAuto.current = true;
    setSelectedId(id);
  }, [viewer, graph.nodes]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setSelectedId(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const selected = graph.nodes.find((n) => n.id === selectedId) ?? null;

  const counts = useMemo(
    () => ({
      builders: graph.nodes.filter((n) => n.kind === "user").length,
      projects: graph.nodes.filter((n) => n.kind === "project").length,
      twins: graph.links.filter((l) => l.kind === "twin").length,
    }),
    [graph.nodes, graph.links],
  );

  const search = (raw: string) => {
    const needle = raw.trim().toLowerCase().replace(/^@/, "");
    if (!needle) return;
    const hit = graph.nodes.find((n) => n.label.toLowerCase().replace(/^@/, "").includes(needle));
    setMiss(!hit);
    if (hit) setSelectedId(hit.id);
  };

  return (
    <main className="fixed inset-0 flex flex-col overflow-hidden bg-bg text-fg">
      <header className="z-30 shrink-0 border-b border-line bg-bg/95 px-4 pt-3 md:px-6">
        <TopNav user={viewer} />
        <h1 className={`${DISPLAY} text-3xl text-fg md:text-5xl`}>The room&apos;s graveyard</h1>
        <p className="mt-2 max-w-3xl pb-3 font-mono text-sm leading-snug text-fg md:text-lg">
          Every dot is a halfbuilt project. Lines connect twins — people stuck on the same thing. Click a project
          to see why.
        </p>
        {fixtureMode ? <p className="pb-3 font-mono text-xs uppercase tracking-[0.16em] text-muted">fixture data</p> : null}
      </header>
      <div className="relative min-h-0 flex-1">
        <HalfbuiltGraph
          data={graph}
          interactive
          spotlightNodeId={selectedId}
          className="h-full w-full"
          onNodeSelect={(node) => {
            setMiss(false);
            setSelectedId(node.id);
          }}
          onBackgroundClick={() => {
            setMiss(false);
            setSelectedId(null);
          }}
        />
        <div className="pointer-events-none absolute inset-0 z-20">
        <form
          className="pointer-events-auto absolute left-3 right-3 top-3 flex gap-2 md:right-auto md:w-[28rem]"
          onSubmit={(event) => {
            event.preventDefault();
            search(query);
          }}
        >
          <input
            value={query}
            onChange={(event) => {
              setQuery(event.target.value);
              setMiss(false);
            }}
            placeholder="login or project title"
            aria-label="Find a person or project"
            className="min-w-0 flex-1 border border-line bg-panel px-3 py-2 font-mono text-base text-fg outline-none placeholder:text-muted"
          />
          {viewer ? (
            <button
              type="button"
              onClick={() => {
                const id = `u:${viewer.id}`;
                if (graph.nodes.some((n) => n.id === id)) setSelectedId(id);
              }}
              className="shrink-0 border border-line bg-panel px-3 py-2 font-mono text-sm text-fg"
            >
              Find me
            </button>
          ) : null}
        </form>
        {miss ? (
          <p className="pointer-events-none absolute left-3 top-16 font-mono text-sm text-muted">No match in the room.</p>
        ) : null}
        <Legend counts={counts} open={legendOpen} onToggle={() => setLegendOpen((v) => !v)} hidden={Boolean(selected)} />
        {selected ? (
          <NodePanel
            node={selected}
            nodes={graph.nodes}
            links={graph.links}
            viewer={viewer}
            onSelect={setSelectedId}
            onClose={() => setSelectedId(null)}
          />
        ) : null}
        </div>
      </div>
    </main>
  );
}

function Legend({
  counts,
  open,
  onToggle,
  hidden,
}: {
  counts: { builders: number; projects: number; twins: number };
  open: boolean;
  onToggle: () => void;
  hidden: boolean;
}) {
  return (
    <div className={`pointer-events-auto fixed bottom-3 left-3 z-20 max-w-[18rem] ${hidden ? "max-md:hidden" : ""}`}>
      <button
        type="button"
        onClick={onToggle}
        className="mb-2 border border-line bg-panel px-3 py-1.5 font-mono text-sm text-fg md:hidden"
      >
        {open ? "Hide legend" : "Legend"}
      </button>
      <section className={`${open ? "block" : "hidden"} border border-line bg-panel shadow-[6px_6px_0_#1b2016] md:block`}>
        <header className="flex items-center gap-2 border-b border-line px-3 py-2">
          <span className="size-2 bg-fg" aria-hidden />
          <span className="font-mono text-sm lowercase text-fg">legend.md</span>
        </header>
        <div className="space-y-2 px-3 py-3 font-mono text-sm text-fg">
          <Row swatch={<LegendMark mark={{ kind: "user", stage: null }} />} label="Person" />
          <Row swatch={<LegendMark mark={{ kind: "project", stage: "mvp" }} />} label="Project" />
          <Row swatch={<LegendMark mark={{ kind: "project", stage: "idea" }} />} label="Idea" />
          <Row swatch={<LegendMark mark={{ kind: "project", stage: "mvp" }} />} label="Mvp" />
          <Row swatch={<LegendMark mark={{ kind: "project", stage: "stalled" }} />} label="Stalled" />
          <Row swatch={<LegendMark mark={{ kind: "project", stage: "shipped" }} />} label="Shipped" />
          <Row swatch={<LegendMark mark={{ kind: "project", stage: "mvp", reviving: true }} />} label="Reviving" />
          <Row swatch={<LegendMark mark={{ kind: "project", stage: "idea", seed: true }} />} label="Seed" />
          <Row swatch={<LegendMark mark={{ link: "twin" }} />} label="Twin line" />
          <Row swatch={<LegendMark mark={{ link: "owns" }} />} label="Owns line" />
          <p className="pt-1 text-muted">
            {counts.builders} builders · {counts.projects} projects · {counts.twins} twin links
          </p>
        </div>
      </section>
    </div>
  );
}

function Row({ swatch, label }: { swatch: React.ReactNode; label: string }) {
  return (
    <p className="flex items-center gap-3">
      <span className="flex h-8 w-8 items-center justify-center">{swatch}</span>
      {label}
    </p>
  );
}

type LegendMarkSpec =
  | { link: "twin" | "owns" }
  | { kind: "user" | "project"; stage: Stage | null; seed?: boolean; reviving?: boolean };

function LegendMark({ mark }: { mark: LegendMarkSpec }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const markRef = useRef(mark);
  markRef.current = mark;
  const pulses = "reviving" in mark && mark.reviving;

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    let frame = 0;
    const draw = () => {
      const current = markRef.current;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const size = 32;
      const px = Math.round(size * dpr);
      if (canvas.width !== px) {
        canvas.width = px;
        canvas.height = px;
      }
      const ctx = canvas.getContext("2d");
      if (!ctx) return;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, size, size);
      if ("link" in current) {
        paintLinkLegend(ctx, size, current.link);
      } else {
        paintPitchNode(
          ctx,
          {
            kind: current.kind,
            label: current.kind === "user" ? "@hb" : "project",
            stage: current.stage,
            isSeed: Boolean(current.seed),
            reviving: Boolean(current.reviving),
            val: 4,
            x: size / 2,
            y: size / 2,
          },
          1,
          {
            alpha: 1,
            hovered: false,
            selected: false,
            showLabel: false,
            radius: current.kind === "user" ? 8 : 7,
            now: Date.now(),
          },
        );
      }
      if ("reviving" in current && current.reviving) frame = requestAnimationFrame(draw);
    };
    draw();
    return () => cancelAnimationFrame(frame);
  }, [pulses]);

  return <canvas ref={ref} className="h-7 w-7 bg-bg" aria-hidden />;
}

function NodePanel({
  node,
  nodes,
  links,
  viewer,
  onSelect,
  onClose,
}: {
  node: GraphNode;
  nodes: GraphNode[];
  links: GraphLink[];
  viewer: UserPublic | null;
  onSelect: (id: string) => void;
  onClose: () => void;
}) {
  const owner = nodes.find((n) => n.kind === "user" && n.userId === node.userId);
  const projects = nodes.filter((n) => n.kind === "project" && n.userId === node.userId);
  const twins = twinRows(node, nodes, links);
  const mine = viewer?.id === node.userId;

  return (
    <section className="pointer-events-auto absolute inset-x-3 bottom-3 z-30 max-h-[70%] min-w-0 overflow-y-auto break-words border border-line bg-panel shadow-[6px_6px_0_#1b2016] md:inset-x-auto md:bottom-auto md:right-3 md:top-3 md:max-h-[calc(100%-1.5rem)] md:w-[22rem]">
      <header className="flex items-center gap-2 border-b border-line px-4 py-2">
        <span className="size-2 bg-fg" aria-hidden />
        <span className="font-mono text-sm lowercase text-fg">{node.kind === "project" ? "project.card" : "person.card"}</span>
        <button type="button" onClick={onClose} className="ml-auto font-mono text-lg text-muted" aria-label="Close">
          ✕
        </button>
      </header>
      <div className="space-y-4 px-4 py-4">
        {node.kind === "project" ? (
          <>
            <h2 className={`${DISPLAY} text-3xl text-fg`}>{node.label}</h2>
            <p className="font-mono text-lg text-fg">{owner?.label ?? `@${node.userId.slice(0, 8)}`}</p>
            {node.stage ? <StagePill stage={node.stage} /> : null}
            {node.oneLiner ? (
              <p className="font-mono text-lg leading-[1.3] text-fg">&ldquo;{node.oneLiner}&rdquo;</p>
            ) : (
              <p className="font-mono text-base text-muted">No reviewer line yet.</p>
            )}
            <div>
              <p className="font-mono text-sm uppercase tracking-[0.14em] text-muted">Twins</p>
              {twins.length === 0 ? <p className="mt-2 font-mono text-base text-muted">No twin link.</p> : null}
              <ul className="mt-2 space-y-2">
                {twins.map((twin) => (
                  <li key={twin.id}>
                    <button type="button" onClick={() => onSelect(twin.id)} className="text-left font-mono text-base text-fg">
                      <span className="text-muted">{twin.label ?? "twin"}</span>
                      <span className="mt-0.5 block">
                        {twin.owner} / {twin.title}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            </div>
            <div className="flex flex-wrap gap-2">
              {node.projectId ? (
                <Link href={`/p/${node.projectId}`} className="border border-line px-3 py-2 font-mono text-sm text-fg">
                  Open project
                </Link>
              ) : null}
              {viewer && !mine ? (
                <Link
                  href={planCovers(viewer.plan, "pro") ? "/me#twins" : "/plans"}
                  className="bg-accent px-3 py-2 font-mono text-sm text-[#0b0d0b]"
                >
                  {planCovers(viewer.plan, "pro") ? "Message them" : "Pro to message"}
                </Link>
              ) : null}
            </div>
          </>
        ) : (
          <>
            <div className="flex items-center gap-3">
              <PersonFace node={node} />
              <h2 className="font-mono text-2xl text-fg">{node.label}</h2>
            </div>
            <p className="font-mono text-sm uppercase tracking-[0.14em] text-muted">Projects</p>
            {projects.length === 0 ? <p className="font-mono text-base text-muted">Nothing on the graph.</p> : null}
            <ul className="space-y-2">
              {projects.map((project) => (
                <li key={project.id}>
                  <button type="button" onClick={() => onSelect(project.id)} className="block w-full break-words text-left font-mono text-base text-fg">
                    {project.label}
                    {project.stage ? <span className="ml-2 text-muted">{project.stage}</span> : null}
                  </button>
                </li>
              ))}
            </ul>
          </>
        )}
      </div>
    </section>
  );
}

function StagePill({ stage }: { stage: Stage }) {
  return (
    <span className="inline-block border border-muted px-2 py-0.5 font-mono text-sm text-fg">{stage}</span>
  );
}

function PersonFace({ node }: { node: GraphNode }) {
  if (node.avatarUrl) {
    return <img src={node.avatarUrl} alt="" className="size-12 border border-line object-cover" />;
  }
  const initials = node.label.replace(/^@/, "").slice(0, 2).toUpperCase();
  return (
    <span className={`${DISPLAY} flex size-12 items-center justify-center border border-line text-lg text-fg`}>
      {initials}
    </span>
  );
}

function twinRows(node: GraphNode, nodes: GraphNode[], links: GraphLink[]) {
  return links
    .filter((link) => link.kind === "twin" && (link.source === node.id || link.target === node.id))
    .map((link) => {
      const otherId = link.source === node.id ? link.target : link.source;
      const other = nodes.find((n) => n.id === otherId);
      if (!other) return null;
      const owner = nodes.find((n) => n.kind === "user" && n.userId === other.userId);
      return { id: other.id, label: link.label, title: other.label, owner: owner?.label ?? "someone" };
    })
    .filter((row): row is { id: string; label: string | null; title: string; owner: string } => row !== null);
}
