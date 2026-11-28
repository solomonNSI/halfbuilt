"use client";

import type { ScanStatus } from "@halfbuilt/shared";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { api, ApiRequestError } from "@/lib/api";
import { SakugaScripts } from "@/components/sakuga/SakugaScripts";
import { fxBurstAt, fxSfxAt } from "@/components/sakuga/fx";

const PLAYFUL: Record<string, string> = {
  queued: "The Reviewer is queuing your READMEs…",
  running: "The Reviewer is reading your READMEs…",
  done: "Done — twins incoming.",
  failed: "The Reviewer tripped on a README.",
};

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
          bar?.set(1);
          if (bar) {
            fxBurstAt(bar, { r: 64 });
            fxSfxAt(bar, "don");
          }
          window.setTimeout(() => router.replace("/me"), 900);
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
    if (!scan || !progressRef.current) return;
    const p = Math.min(1, Math.max(0, scan.progress / 100));
    progressRef.current.set(p);
  }, [scan]);

  async function handleRescan() {
    setRescanBusy(true);
    doneFxRef.current = false;
    progressRef.current?.reset();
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
    <SakugaScripts names={["progress", "button"]} />
    <main className="mx-auto flex min-h-screen max-w-xl flex-col justify-center gap-10 px-6 py-16">
      <h1 className="sk-display text-4xl md:text-5xl">Reviewing your repos</h1>
      <p className="text-lg font-medium italic text-muted">{subtitle}</p>

      <sakuga-progress ref={progressRef} label={label} value={0} />

      {!scan ? <p className="text-muted">Connecting to the Reviewer…</p> : null}

      {status === "failed" ? (
        <div className="sk-card max-w-md space-y-4 p-5">
          <p className="font-medium text-reviving">{scan?.error ?? "Scan failed"}</p>
          <sakuga-button
            type="button"
            variant="secondary"
            disabled={rescanBusy}
            onClick={() => void handleRescan()}
          >
            {rescanBusy ? "Retrying…" : "Try again"}
          </sakuga-button>
        </div>
      ) : null}

      {error ? <p className="text-sm text-reviving">{error}</p> : null}
    </main>
  </>
  );
}