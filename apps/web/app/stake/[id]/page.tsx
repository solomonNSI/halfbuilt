"use client";

import type { ProjectReport, StakeDetailResponse, StakeSummary } from "@halfbuilt/shared";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";
import { ApiRequestError, api } from "@/lib/api";

function BigCountdown({ deadlineAt }: { deadlineAt: string }) {
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, []);

  const totalSec = Math.max(0, Math.floor((new Date(deadlineAt).getTime() - now) / 1000));
  const days = Math.floor(totalSec / 86_400);
  const hours = Math.floor((totalSec % 86_400) / 3600);
  const minutes = Math.floor((totalSec % 3600) / 60);
  const seconds = totalSec % 60;
  const pad = (n: number) => String(n).padStart(2, "0");

  return (
    <p className="font-mono text-5xl font-semibold tracking-tight text-reviving sm:text-6xl">
      {days}d {pad(hours)}:{pad(minutes)}:{pad(seconds)}
    </p>
  );
}

function ReportView({ report }: { report: ProjectReport }) {
  return (
    <section className="flex flex-col gap-8">
      <div>
        <p className="text-xs font-medium uppercase tracking-widest text-muted">Why it died</p>
        <p className="mt-2 border-l-2 border-reviving pl-4 text-lg text-fg">{report.whyItDied}</p>
      </div>

      <div>
        <p className="text-xs font-medium uppercase tracking-widest text-muted">Missing to finish</p>
        <ul className="mt-3 flex flex-col gap-2">
          {report.missingToFinish.map((item) => (
            <li key={item} className="flex items-start gap-3 rounded-lg border border-line bg-panel px-3 py-2">
              <span className="mt-0.5 text-accent" aria-hidden>
                ☐
              </span>
              <span>{item}</span>
            </li>
          ))}
        </ul>
      </div>

      <div>
        <p className="text-xs font-medium uppercase tracking-widest text-muted">Finishing plan</p>
        <ol className="mt-3 list-decimal space-y-2 pl-5 text-fg">
          {report.finishingPlan.map((step) => (
            <li key={step}>{step}</li>
          ))}
        </ol>
      </div>

      <div>
        <p className="text-xs font-medium uppercase tracking-widest text-muted">The other half</p>
        <p className="mt-2 text-muted">{report.otherHalf}</p>
      </div>

      <p className="text-sm text-muted">
        {report.verdict} · {report.stage} · {report.percentBuilt}% built · looking for {report.lookingFor}
      </p>
      <p className="text-sm text-fg">{report.purpose}</p>
    </section>
  );
}

function ShipForm({
  stakeId,
  onShipped,
}: {
  stakeId: string;
  onShipped: (detail: StakeDetailResponse, refundId: string | null) => void;
}) {
  const [demoUrl, setDemoUrl] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const result = await api.shipStake(stakeId, { demoUrl });
      const detail = await api.stake(stakeId);
      onShipped(detail, result.refundId);
    } catch (err) {
      setError(err instanceof ApiRequestError ? err.message : "Could not ship.");
      setBusy(false);
    }
  }

  return (
    <form onSubmit={(event) => void onSubmit(event)} className="rounded-xl border border-line bg-panel p-5">
      <label htmlFor="demo-url" className="text-sm font-medium text-fg">
        Demo URL
      </label>
      <p className="mt-1 text-sm text-muted">A new push since you staked, and this URL has to answer.</p>
      <input
        id="demo-url"
        type="url"
        required
        value={demoUrl}
        onChange={(event) => setDemoUrl(event.target.value)}
        placeholder="https://"
        className="mt-3 w-full rounded-lg border border-line bg-bg px-3 py-2 text-fg placeholder:text-muted focus:border-accent focus:outline-none"
      />
      <button
        type="submit"
        disabled={busy || demoUrl.trim().length === 0}
        className="mt-4 rounded-md bg-accent px-4 py-2 text-sm font-semibold text-bg disabled:opacity-60"
      >
        {busy ? "Checking…" : "Ship it"}
      </button>
      {error ? <p className="mt-3 text-sm text-reviving">{error}</p> : null}
    </form>
  );
}

function StakeView({
  detail,
  refundWarning,
  onShipped,
}: {
  detail: StakeDetailResponse;
  refundWarning: string | null;
  onShipped: (detail: StakeDetailResponse, refundId: string | null) => void;
}) {
  const { stake, report } = detail;

  switch (stake.status) {
    case "pending":
      return (
        <p className="flex items-center gap-3 text-lg text-fg">
          <span className="inline-block h-2.5 w-2.5 animate-pulse rounded-full bg-reviving" aria-hidden />
          Waiting for Mollie to confirm your payment…
        </p>
      );
    case "failed":
      return (
        <div className="flex flex-col gap-4">
          <p className="text-lg text-fg">This payment didn’t go through.</p>
          <Link href="/me" className="text-accent hover:underline">
            Back to your projects
          </Link>
        </div>
      );
    case "active":
      return (
        <div className="flex flex-col gap-10">
          <div>
            <p className="text-sm font-medium uppercase tracking-widest text-reviving">Reviving</p>
            <BigCountdown deadlineAt={stake.deadlineAt} />
            <p className="mt-2 text-sm text-muted">Ship before the deadline and the €5 comes back.</p>
          </div>
          {report ? <ReportView report={report} /> : <p className="text-muted">The Reviewer report isn’t on this project yet.</p>}
          <ShipForm stakeId={stake.id} onShipped={onShipped} />
        </div>
      );
    case "shipped":
    case "refunded":
      return (
        <Celebration stake={stake} refundWarning={stake.status === "shipped" ? refundWarning : null} />
      );
    case "missed":
      return (
        <div className="flex flex-col gap-4">
          <p className="text-3xl font-semibold text-fg">Missed. €5 went to the pot.</p>
          <Link href="/me" className="text-accent hover:underline">
            Back to your projects
          </Link>
        </div>
      );
    default: {
      const unreachable: never = stake.status;
      return unreachable;
    }
  }
}

function Celebration({ stake, refundWarning }: { stake: StakeSummary; refundWarning: string | null }) {
  return (
    <div className="flex flex-col gap-4">
      <p className="text-3xl font-semibold text-accent">Shipped. €5 refunded via Mollie (test mode)</p>
      {refundWarning ? <p className="text-sm text-reviving">{refundWarning}</p> : null}
      {stake.demoUrl ? (
        <a href={stake.demoUrl} target="_blank" rel="noreferrer" className="text-accent hover:underline">
          Open the demo
        </a>
      ) : null}
      <Link href="/me" className="text-sm text-muted hover:text-fg">
        Back to your projects
      </Link>
    </div>
  );
}

export default function StakePage() {
  const params = useParams();
  const rawId = params.id;
  const id = typeof rawId === "string" ? rawId : Array.isArray(rawId) ? rawId[0] ?? "" : "";

  const [detail, setDetail] = useState<StakeDetailResponse | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [refundWarning, setRefundWarning] = useState<string | null>(null);

  useEffect(() => {
    if (!id) return;
    let cancelled = false;
    let timer = 0;

    async function load() {
      try {
        const next = await api.stake(id);
        if (cancelled) return;
        setDetail(next);
        setLoadError(null);
        if (next.stake.status === "pending") {
          timer = window.setTimeout(() => void load(), 1500);
        }
      } catch (err) {
        if (cancelled) return;
        const message = err instanceof ApiRequestError ? err.message : "Could not load this stake.";
        const terminal = err instanceof ApiRequestError && (err.status === 401 || err.status === 403 || err.status === 404);
        setLoadError(message);
        if (!terminal) timer = window.setTimeout(() => void load(), 1500);
      }
    }

    void load();
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [id]);

  function onShipped(next: StakeDetailResponse, refundId: string | null) {
    setDetail(next);
    setRefundWarning(refundId ? null : "Mollie refund did not complete. The stake stays shipped.");
  }

  const title = detail?.project.title ?? "Stake";

  return (
    <main className="mx-auto flex min-h-screen max-w-2xl flex-col gap-8 bg-bg px-6 py-16 text-fg">
      <header>
        <p className="text-sm font-medium uppercase tracking-widest text-accent">Stake to revive</p>
        <h1 className="mt-2 text-4xl font-semibold tracking-tight">{title}</h1>
        {detail ? (
          <p className="mt-2 text-muted">
            €{(detail.stake.amountCents / 100).toFixed(0)} · {detail.stake.deadlineDays} days
          </p>
        ) : null}
      </header>

      {!id ? <p className="text-muted">Missing stake.</p> : null}
      {id && !detail && !loadError ? <p className="text-muted">Loading stake…</p> : null}
      {loadError && !detail ? (
        <div className="flex flex-col gap-3">
          <p className="text-reviving">{loadError}</p>
          <Link href="/me" className="text-accent hover:underline">
            Back to your projects
          </Link>
        </div>
      ) : null}
      {detail ? <StakeView detail={detail} refundWarning={refundWarning} onShipped={onShipped} /> : null}
    </main>
  );
}
