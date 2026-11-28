"use client";

import type { ScanStatus } from "@halfbuilt/shared";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { api, ApiRequestError } from "@/lib/api";
import { ProgressBar } from "@/components/ui/ProgressBar";

const PLAYFUL: Record<string, string> = {
  queued: "The Reviewer is queuing your READMEs…",
  running: "The Reviewer is reading your READMEs…",
  done: "Done — twins incoming.",
  failed: "The Reviewer tripped on a README.",
};

export function JoinPageClient() {
  const router = useRouter();
  const [scan, setScan] = useState<ScanStatus | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [rescanBusy, setRescanBusy] = useState(false);

  const poll = useCallback(async () => {
    try {
      const status = await api.scanStatus();
      setScan(status);
      setError(null);
      if (status.status === "done") {
        router.replace("/me");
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

  async function handleRescan() {
    setRescanBusy(true);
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

  return (
    <main className="mx-auto flex min-h-screen max-w-xl flex-col justify-center gap-8 px-6 py-16">
      <div>
        <h1 className="text-4xl font-semibold tracking-tight">Reviewing your repos</h1>
        <p className="mt-3 text-lg text-muted">{subtitle}</p>
      </div>

      {scan ? (
        <div>
          <ProgressBar value={scan.progress} label={`${scan.processed} / ${scan.total} READMEs`} />
          <p className="mt-2 text-sm text-muted">{scan.progress}%</p>
        </div>
      ) : (
        <p className="text-muted">Connecting to the Reviewer…</p>
      )}

      {status === "failed" ? (
        <div className="rounded-xl border border-reviving/40 bg-panel p-5">
          <p className="text-reviving">{scan?.error ?? "Scan failed"}</p>
          <button
            type="button"
            disabled={rescanBusy}
            onClick={() => void handleRescan()}
            className="mt-4 rounded-lg bg-accent px-4 py-2 text-sm font-semibold text-bg disabled:opacity-50"
          >
            {rescanBusy ? "Retrying…" : "Try again"}
          </button>
        </div>
      ) : null}

      {error ? <p className="text-sm text-reviving">{error}</p> : null}
    </main>
  );
}