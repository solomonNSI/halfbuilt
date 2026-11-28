"use client";

import type { MeResponse } from "@halfbuilt/shared";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { api, ApiRequestError } from "@/lib/api";
import { MOCK_ME } from "@/components/me/mock";
import { Kicker } from "@/components/ui/Kicker";
import { SakugaScripts } from "@/components/sakuga/SakugaScripts";
import { fxBurstAt, fxSfxAt } from "@/components/sakuga/fx";

export function JoinConfessClient() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const mockMode = searchParams.get("mock") === "1";
  const [data, setData] = useState<MeResponse | null>(mockMode ? MOCK_ME : null);
  const [text, setText] = useState("");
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
    if (topProject?.confession) setText(topProject.confession.slice(0, 180));
  }, [topProject?.confession, topProject?.id]);

  async function finish(redirectMock: boolean) {
    setBusy(true);
    setError(null);
    try {
      const trimmed = text.trim();
      if (!mockMode && topProject && trimmed) {
        await api.patchProject(topProject.id, { confession: trimmed });
      }
      const btn = btnRef.current;
      btn?.done();
      if (btn) {
        fxBurstAt(btn, { r: 48 });
        fxSfxAt(btn, "don");
      }
      window.setTimeout(() => {
        router.push(redirectMock ? "/me?mock=1&don=1" : "/me?don=1");
      }, 700);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save confession");
      setBusy(false);
    }
  }

  return (
    <>
      <SakugaScripts names={["button"]} paletteBoot />
      <main className="sk-page mx-auto flex min-h-screen w-full max-w-xl flex-col gap-6 py-10 pt-[max(2.5rem,env(safe-area-inset-top))] sm:py-14">
        <Kicker>/// STEP 3 / CONFESSION</Kicker>
        <h1 className="sk-display text-[clamp(1.75rem,7vw,2.75rem)]">
          Why did it <span className="sk-lime">die?</span>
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
          <div className="panel-inner">
            <textarea
              value={text}
              onChange={(e) => setText(e.target.value.slice(0, 180))}
              maxLength={180}
              rows={4}
              placeholder="I spent three weekends picking a font."
              className="sk-textarea"
              disabled={!topProject}
            />
            <p className="mt-2 text-right text-xs text-muted">{text.length}/180</p>
            {error ? <p className="sk-error">{error}</p> : null}
            <div className="mt-4">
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