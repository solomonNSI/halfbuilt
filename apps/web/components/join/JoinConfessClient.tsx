"use client";

import type { MeResponse } from "@halfbuilt/shared";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { api, ApiRequestError } from "@/lib/api";
import { MOCK_ME } from "@/components/me/mock";
import { Kicker } from "@/components/ui/Kicker";
import { TopNav } from "@/components/ui/TopNav";
import { SakugaScripts } from "@/components/sakuga/SakugaScripts";
import { fxBurstAt, fxSfxAt } from "@/components/sakuga/fx";

export function JoinConfessClient() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const mockMode = searchParams.get("mock") === "1";
  const [data, setData] = useState<MeResponse | null>(mockMode ? MOCK_ME : null);
  const [whatWorks, setWhatWorks] = useState("");
  const [confession, setConfession] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const btnRef = useRef<SakugaButtonElement>(null);

  const topProject = useMemo(() => {
    if (!data) return null;
    const picked = data.projects.filter((p) => p.selected && p.scanStatus === "reviewed");
    return picked[0] ?? data.projects.find((p) => p.scanStatus === "reviewed") ?? null;
  }, [data]);

  useEffect(() => {
    if (mockMode) {
      setData(MOCK_ME);
      return;
    }
    api
      .me()
      .then(setData)
      .catch((err: unknown) => {
        if (err instanceof ApiRequestError && err.code === "UNAUTHENTICATED") {
          router.replace("/");
          return;
        }
        setError(err instanceof Error ? err.message : "Could not load profile");
      });
  }, [mockMode, router]);

  useEffect(() => {
    if (!topProject) return;
    setWhatWorks((topProject.whatWorks ?? "").slice(0, 280));
    setConfession((topProject.confession ?? "").slice(0, 280));
  }, [topProject?.confession, topProject?.whatWorks, topProject?.id]);

  async function finish(redirectMock: boolean) {
    setBusy(true);
    setError(null);
    try {
      if (!mockMode && topProject) {
        const w = whatWorks.trim() || null;
        const c = confession.trim() || null;
        const prevW = topProject.whatWorks?.trim() || null;
        const prevC = topProject.confession?.trim() || null;
        if (w !== prevW || c !== prevC) {
          await api.patchProject(topProject.id, { whatWorks: w, confession: c });
        }
      }
      const btn = btnRef.current;
      btn?.done?.();
      if (btn) {
        fxBurstAt(btn, { r: 48 });
        fxSfxAt(btn, "don");
      }
      window.setTimeout(() => {
        router.push(redirectMock ? "/me?mock=1&don=1" : "/me?don=1");
      }, 700);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save answers");
      setBusy(false);
    }
  }

  return (
    <>
      <SakugaScripts names={["button"]} paletteBoot />
      <main className="sk-page mx-auto flex min-h-screen w-full max-w-xl flex-col gap-6 py-10 pt-[max(2rem,env(safe-area-inset-top))] sm:py-14">
        <TopNav minimal />
        <Kicker>/// STEP 3 / TWO QUESTIONS</Kicker>
        <h1 className="sk-display text-[clamp(1.55rem,6vw,2.5rem)] leading-[0.95]">
          What works? Where did you <span className="sk-lime">stop?</span>
        </h1>
        {topProject ? (
          <p className="text-sm text-muted">
            Top pick: <span className="text-fg">{topProject.title}</span>
          </p>
        ) : null}

        <div className="sk-terminal">
          <div className="panel-head">
            <span className="panel-head-title">
              <span className="panel-head-dot" aria-hidden />
              confession.md
            </span>
            <span className="panel-head-tag">OPTIONAL</span>
          </div>
          <div className="panel-inner space-y-4">
            <label className="block">
              <span className="text-[10px] font-bold uppercase tracking-widest text-muted">What already works?</span>
              <textarea
                value={whatWorks}
                onChange={(e) => setWhatWorks(e.target.value.slice(0, 280))}
                maxLength={280}
                rows={3}
                placeholder="Receipt photo → structured expenses, locally."
                className="sk-textarea mt-2"
                disabled={!topProject}
              />
            </label>
            <label className="block">
              <span className="text-[10px] font-bold uppercase tracking-widest text-muted">Where did you stop?</span>
              <textarea
                value={confession}
                onChange={(e) => setConfession(e.target.value.slice(0, 280))}
                maxLength={280}
                rows={3}
                placeholder="Never wired the dashboard import."
                className="sk-textarea mt-2"
                disabled={!topProject}
              />
            </label>
            {error ? <p className="sk-error">{error}</p> : null}
            <div>
              <sakuga-button
                ref={btnRef}
                type="button"
                disabled={busy || !topProject}
                onClick={() => void finish(mockMode)}
              >
                {busy ? "Finding…" : "Find my twins"}
              </sakuga-button>
            </div>
          </div>
        </div>

        <Link
          href={mockMode ? "/me?mock=1" : "/me"}
          className="sk-link text-sm"
          onClick={(e) => {
            if (busy) e.preventDefault();
          }}
        >
          skip →
        </Link>
      </main>
    </>
  );
}