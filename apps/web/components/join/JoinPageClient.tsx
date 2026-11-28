"use client";

import type { ScanStatus } from "@halfbuilt/shared";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { api, ApiRequestError } from "@/lib/api";
import { Kicker } from "@/components/ui/Kicker";
import { TopNav } from "@/components/ui/TopNav";
import { SakugaScripts } from "@/components/sakuga/SakugaScripts";
import { fxBurstAt, fxSfxAt } from "@/components/sakuga/fx";

const PLAYFUL: Record<string, string> = {
  queued: "The Reviewer is queuing your READMEs…",
  running: "The Reviewer is reading your READMEs…",
  done: "Done — pick your halfbuilts.",
  failed: "The Reviewer tripped on a README.",
};

/** The custom element only gains set() once /sakuga-vfx/progress.js has loaded; until then fall back to the attribute. */
function setProgress(el: SakugaProgressElement | null, value: number) {
  if (!el) return;
  if (typeof el.set === "function") el.set(value);
  else el.setAttribute("value", String(value));
}

export function JoinPageClient() {
  const router = useRouter();
  const progressRef = useRef<SakugaProgressElement>(null);
  const doneFxRef = useRef(false);
  const [scan, setScan] = useState<ScanStatus | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [rescanBusy, setRescanBusy] = useState(false);

  const poll = useCallback(async () => {
    try {
      const status = await api.scanStatus();
      setScan(status);
      setError(null);
      if (status.status === "done") {
        if (!doneFxRef.current) {
          doneFxRef.current = true;
          const bar = progressRef.current;
          setProgress(bar, 1);
          if (bar) {
            fxBurstAt(bar, { r: 64 });
            fxSfxAt(bar, "don");
          }
          window.setTimeout(() => router.replace("/join/pick"), 900);
        }
        return;
      }
    } catch (err) {
      if (err instanceof ApiRequestError && err.code === "UNAUTHENTICATED") {
        router.push("/");
        return;
      }
      setError(err instanceof Error ? err.message : "Could not load scan status");
    }
  }, [router]);

  useEffect(() => {
    void poll();
    const id = window.setInterval(() => void poll(), 1000);
    return () => window.clearInterval(id);
  }, [poll]);

  useEffect(() => {
    if (!scan) return;
    setProgress(progressRef.current, Math.min(1, Math.max(0, scan.progress / 100)));
  }, [scan]);

  async function handleRescan() {
    setRescanBusy(true);
    doneFxRef.current = false;
    progressRef.current?.reset?.();
    try {
      const status = await api.rescan();
      setScan(status);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Rescan failed");
    } finally {
      setRescanBusy(false);
    }
  }

  const status = scan?.status ?? "queued";
  const subtitle = scan?.message ?? PLAYFUL[status] ?? PLAYFUL.running;
  const label = scan ? `${scan.processed} / ${scan.total} READMEs` : "Connecting…";

  return (
    <>
      <SakugaScripts names={["progress", "button"]} paletteBoot />
      <main className="sk-page mx-auto flex min-h-screen w-full max-w-xl flex-col justify-center gap-6 py-10 pt-[max(2rem,env(safe-area-inset-top))] sm:gap-8 sm:py-16">
        <TopNav minimal />
        <Kicker>/// STEP 1 / SCAN</Kicker>
        <h1 className="sk-display text-[clamp(1.75rem,7vw,2.75rem)]">
          Reviewing your <span className="sk-lime">repos.</span>
        </h1>
        <p className="text-sm text-muted sm:text-[15px]">{subtitle}</p>

        <div className="sk-terminal scan-live">
          <div className="panel-head">
            <span className="panel-head-title">
              <span className="panel-head-dot" aria-hidden />
              reviewer.run
            </span>
            <span className="panel-head-tag">REVIEWER</span>
          </div>
          <div className="panel-inner">
            <sakuga-progress ref={progressRef} label={label} value={0} />
            {!scan ? <p className="mt-3 text-sm text-muted">Connecting to the Reviewer…</p> : null}
          </div>
        </div>

        {status === "failed" ? (
          <div className="sk-terminal w-full max-w-md">
            <div className="panel-head">
              <span className="panel-head-title">
                <span className="panel-head-dot" aria-hidden />
                reviewer.err
              </span>
              <span className="panel-head-tag">LOCAL</span>
            </div>
            <div className="panel-inner space-y-4">
              <p className="sk-error border-0 p-0">{scan?.error ?? "Scan failed"}</p>
              <sakuga-button
                type="button"
                variant="secondary"
                disabled={rescanBusy}
                onClick={() => void handleRescan()}
              >
                {rescanBusy ? "Retrying…" : "Try again"}
              </sakuga-button>
            </div>
          </div>
        ) : null}

        {error ? <p className="sk-error">{error}</p> : null}
      </main>
    </>
  );
}