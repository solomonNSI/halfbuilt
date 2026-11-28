"use client";

import type { MeResponse, ProjectSummary } from "@halfbuilt/shared";
import { MAX_SELECTED_PROJECTS } from "@halfbuilt/shared";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { api, ApiRequestError } from "@/lib/api";
import { MOCK_ME } from "@/components/me/mock";
import { UnpushedForm } from "@/components/me/UnpushedForm";
import { Kicker } from "@/components/ui/Kicker";
import { TopNav } from "@/components/ui/TopNav";
import { Pill } from "@/components/ui/Pill";
import { SakugaScripts } from "@/components/sakuga/SakugaScripts";

function pickSubtitle(reviewed: ProjectSummary[], selected: Record<string, boolean>): string {
  const preselected = reviewed.filter((p) => selected[p.id]).length;
  if (preselected === 6 && reviewed.length >= 7) {
    return "Six are picked; room for a seventh.";
  }
  return "Pick up to 7 for the graph.";
}

export function JoinPickClient() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const mockMode = searchParams.get("mock") === "1";
  const [data, setData] = useState<MeResponse | null>(mockMode ? MOCK_ME : null);
  const [selected, setSelected] = useState<Record<string, boolean>>({});
  const [roomMsg, setRoomMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const initialSelected = useRef<Set<string>>(new Set());

  const reviewed = useMemo(
    () => data?.projects.filter((p) => p.scanStatus === "reviewed") ?? [],
    [data],
  );
  const noReviewed = data != null && reviewed.length === 0;

  const syncSelection = useCallback((projects: ProjectSummary[]) => {
    const map: Record<string, boolean> = {};
    const init = new Set<string>();
    for (const p of projects) {
      map[p.id] = p.selected;
      if (p.selected) init.add(p.id);
    }
    initialSelected.current = init;
    setSelected(map);
  }, []);

  const reloadMe = useCallback(async () => {
    if (mockMode) {
      setData(MOCK_ME);
      syncSelection(MOCK_ME.projects.filter((p) => p.scanStatus === "reviewed"));
      return;
    }
    const me = await api.me();
    setData(me);
    syncSelection(me.projects.filter((p) => p.scanStatus === "reviewed"));
  }, [mockMode, syncSelection]);

  useEffect(() => {
    if (mockMode) {
      setData(MOCK_ME);
      syncSelection(MOCK_ME.projects.filter((p) => p.scanStatus === "reviewed"));
      return;
    }
    api
      .me()
      .then((me) => {
        setData(me);
        syncSelection(me.projects.filter((p) => p.scanStatus === "reviewed"));
      })
      .catch((err: unknown) => {
        if (err instanceof ApiRequestError && err.code === "UNAUTHENTICATED") {
          router.replace("/");
          return;
        }
        setError(err instanceof Error ? err.message : "Could not load projects");
      });
  }, [mockMode, router, syncSelection]);

  const selectedCount = useMemo(
    () => Object.values(selected).filter(Boolean).length,
    [selected],
  );

  const meHref = mockMode ? "/me?mock=1" : "/me";

  function toggleProject(id: string, next: boolean) {
    setRoomMsg(null);
    if (next && !selected[id] && selectedCount >= MAX_SELECTED_PROJECTS) {
      setRoomMsg("Seven max — uncheck one to make room.");
      return;
    }
    setSelected((prev) => ({ ...prev, [id]: next }));
  }

  async function handleKeep() {
    if (selectedCount > MAX_SELECTED_PROJECTS) {
      setRoomMsg("Seven max — uncheck one to make room.");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      if (mockMode) {
        router.push("/join/confess?mock=1");
        return;
      }
      const nextIds = new Set(Object.entries(selected).filter(([, on]) => on).map(([id]) => id));
      const prev = initialSelected.current;
      for (const id of prev) {
        if (!nextIds.has(id)) await api.patchProject(id, { selected: false });
      }
      for (const id of nextIds) {
        if (!prev.has(id)) await api.patchProject(id, { selected: true });
      }
      router.push("/join/confess");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save selection");
    } finally {
      setBusy(false);
    }
  }

  async function handleUnpushed(title: string, description: string) {
    if (mockMode) {
      setError("Mock mode — unpushed project not sent to API");
      return;
    }
    await api.createUnpushedProject({ title, description });
    await reloadMe();
  }

  const headline = noReviewed ? (
    <>
      No public repo <span className="sk-lime">ready yet.</span>
    </>
  ) : (
    <>
      Pick <span className="sk-lime">up to 7.</span>
    </>
  );

  return (
    <>
      <SakugaScripts names={["checkbox", "button"]} paletteBoot />
      <main className="sk-page mx-auto flex min-h-screen w-full max-w-xl flex-col gap-6 py-10 pt-[max(2rem,env(safe-area-inset-top))] sm:py-14">
        <TopNav minimal />
        <Kicker>/// STEP 2 / PICK</Kicker>
        <h1 className="sk-display text-[clamp(1.75rem,7vw,2.75rem)]">{headline}</h1>

        {noReviewed ? (
          <>
            <p className="text-sm text-muted">
              We couldn&apos;t find a finished-enough public repo to review.
            </p>
            <UnpushedForm onSubmit={handleUnpushed} />
            <Link href={meHref} className="join-link-alt w-fit text-sm">
              Continue to /me
            </Link>
            {error ? <p className="sk-error">{error}</p> : null}
          </>
        ) : (
          <>
            <p className="text-sm text-muted">{pickSubtitle(reviewed, selected)}</p>

            <div className="sk-terminal">
              <div className="panel-head">
                <span className="panel-head-title">
                  <span className="panel-head-dot" aria-hidden />
                  graph.seed
                </span>
                <span className="panel-head-tag">LOCAL</span>
              </div>
              <div className="panel-inner">
                {!data && !error ? <p className="text-muted">Loading your repos…</p> : null}
                <div className="pick-list">
                  {reviewed.map((p) => (
                    <PickRow
                      key={p.id}
                      project={p}
                      checked={!!selected[p.id]}
                      onChange={(on) => toggleProject(p.id, on)}
                    />
                  ))}
                </div>
                {roomMsg ? <p className="sk-error">{roomMsg}</p> : null}
                {error ? <p className="sk-error">{error}</p> : null}
                <div className="mt-4">
                  <sakuga-button type="button" disabled={busy || reviewed.length === 0} onClick={() => void handleKeep()}>
                    {busy ? "Saving…" : "Keep these"}
                  </sakuga-button>
                </div>
              </div>
            </div>

            <Link href={meHref} className="sk-link text-sm">
              skip →
            </Link>
          </>
        )}
      </main>
    </>
  );
}

function PickRow({
  project,
  checked,
  onChange,
}: {
  project: ProjectSummary;
  checked: boolean;
  onChange: (on: boolean) => void;
}) {
  const ref = useRef<SakugaCheckboxElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el || el.checked === checked) return;
    el.checked = checked;
  }, [checked]);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const onFlip = () => onChange(el.checked);
    el.addEventListener("change", onFlip);
    return () => el.removeEventListener("change", onFlip);
  }, [onChange]);

  const pct = project.percentBuilt != null ? `${Math.round(project.percentBuilt)}%` : null;

  return (
    <label className="pick-row cursor-pointer">
      <sakuga-checkbox ref={ref} checked={checked} name="pick" />
      <span>
        <span className="font-bold text-fg">{project.title}</span>
        {project.stage ? (
          <>
            {" "}
            <Pill variant={project.stage} className="ml-1 align-middle">
              {project.stage}
            </Pill>
          </>
        ) : null}
        {pct ? <span className="text-muted"> · {pct} built</span> : null}
        {project.oneLiner ? <span className="mt-1 block text-muted">{project.oneLiner}</span> : null}
      </span>
    </label>
  );
}