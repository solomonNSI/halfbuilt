"use client";

import type { ProjectReport, StakeDetailResponse, StakeSummary } from "@halfbuilt/shared";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useRef, useState, type FormEvent, type ReactNode, type RefObject } from "react";
import { SakugaScripts } from "@/components/sakuga/SakugaScripts";
import { SkCard } from "@/components/sakuga/SkCard";
import { fxBurstAt, fxPuffAt, fxSfxAt } from "@/components/sakuga/fx";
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
    <p className="max-w-full font-[family-name:var(--font-display)] text-[clamp(1.75rem,9vw,3.75rem)] font-extrabold italic leading-none tracking-tight text-ink">
      {days}d {pad(hours)}:{pad(minutes)}:{pad(seconds)}
    </p>
  );
}

function Eyebrow({ children }: { children: ReactNode }) {
  return (
    <p className="font-[family-name:var(--font-display)] text-xs font-extrabold uppercase tracking-widest text-muted">
      {children}
    </p>
  );
}

function ReportView({ report }: { report: ProjectReport }) {
  return (
    <section className="flex w-full min-w-0 flex-col gap-8">
      <div>
        <Eyebrow>Why it died</Eyebrow>
        <p className="mt-2 border-l-[3px] border-pink pl-4 text-lg text-ink">{report.whyItDied}</p>
      </div>

      <div>
        <Eyebrow>Missing to finish</Eyebrow>
        <ul className="mt-3 flex flex-col gap-2">
          {report.missingToFinish.map((item) => (
            <li
              key={item}
              className="flex w-full min-w-0 items-start gap-3 break-words rounded-[15px] border-2 border-ink bg-panel px-3 py-2 shadow-[2px_3px_0_#b8b3ff] sm:border-[3px] sm:shadow-[var(--shadow-sk-sm)]"
            >
              <span className="mt-0.5 font-extrabold text-accent" aria-hidden>
                ☐
              </span>
              <span>{item}</span>
            </li>
          ))}
        </ul>
      </div>

      <div>
        <Eyebrow>Finishing plan</Eyebrow>
        <ol className="mt-3 list-decimal space-y-2 pl-5 font-[family-name:var(--font-display)] font-extrabold italic text-ink">
          {report.finishingPlan.map((step) => (
            <li key={step}>{step}</li>
          ))}
        </ol>
      </div>

      <div>
        <Eyebrow>The other half</Eyebrow>
        <p className="mt-2 text-muted">{report.otherHalf}</p>
      </div>

      <p className="text-sm text-muted">
        {report.verdict} · {report.stage} · {report.percentBuilt}% built · looking for {report.lookingFor}
      </p>
      <p className="text-ink">{report.purpose}</p>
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
  const buttonRef = useRef<SakugaButtonElement>(null);

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const result = await api.shipStake(stakeId, { demoUrl });
      buttonRef.current?.done();
      const detail = await api.stake(stakeId);
      onShipped(detail, result.refundId);
    } catch (err) {
      setError(err instanceof ApiRequestError ? err.message : "Could not ship.");
      setBusy(false);
    }
  }

  return (
    <SkCard className="w-full max-w-full max-sm:border-2 max-sm:p-4 max-sm:shadow-[2px_3px_0_#b8b3ff]">
      <form onSubmit={(event) => void onSubmit(event)} className="flex flex-col gap-4">
        <label htmlFor="demo-url" className="font-[family-name:var(--font-display)] text-lg font-extrabold italic text-ink">
          Demo URL
        </label>
        <p className="text-sm text-muted">A new push since you staked, and this URL has to answer.</p>
        <input
          id="demo-url"
          type="url"
          required
          value={demoUrl}
          onChange={(event) => setDemoUrl(event.target.value)}
          placeholder="https://"
          style={{ fontSize: 16 }}
          className="sk-input w-full max-w-full text-base"
        />
        <sakuga-button ref={buttonRef} type="submit" disabled={busy || demoUrl.trim().length === 0} className="stake-host">
          {busy ? "Checking…" : "Ship it"}
        </sakuga-button>
        {error ? <p className="font-semibold italic text-pink">{error}</p> : null}
      </form>
    </SkCard>
  );
}

function Celebration({
  stake,
  refundWarning,
  onRetry,
  retrying,
}: {
  stake: StakeSummary;
  refundWarning: string | null;
  onRetry: () => void;
  retrying: boolean;
}) {
  return (
    <div className="flex flex-col gap-4">
      <p className="max-w-full font-[family-name:var(--font-display)] text-[clamp(1.75rem,8vw,2.25rem)] font-extrabold italic leading-tight text-accent">
        Shipped. €5 refunded via Mollie (test mode)
      </p>
      {refundWarning ? <p className="font-semibold italic text-pink">{refundWarning}</p> : null}
      {stake.status === "shipped" ? (
        <sakuga-button type="button" disabled={retrying} onClick={onRetry} className="stake-host">
          {retrying ? "Retrying…" : "Retry refund"}
        </sakuga-button>
      ) : null}
      {stake.demoUrl ? (
        <a href={stake.demoUrl} target="_blank" rel="noreferrer" className="sk-link text-lg">
          Open the demo
        </a>
      ) : null}
      <Link href="/me" className="sk-link">
        Back to your projects
      </Link>
    </div>
  );
}

function StakeView({
  detail,
  refundWarning,
  writing,
  onShipped,
  onRetry,
  retrying,
  countdownRef,
  reportRef,
}: {
  detail: StakeDetailResponse;
  refundWarning: string | null;
  writing: boolean;
  onShipped: (detail: StakeDetailResponse, refundId: string | null) => void;
  onRetry: () => void;
  retrying: boolean;
  countdownRef: RefObject<HTMLDivElement | null>;
  reportRef: RefObject<HTMLDivElement | null>;
}) {
  const { stake, report } = detail;

  switch (stake.status) {
    case "pending":
      return (
        <p className="flex items-start gap-3 break-words font-[family-name:var(--font-display)] text-[clamp(1.25rem,5vw,1.5rem)] font-extrabold italic text-ink">
          <span className="inline-block h-3 w-3 animate-pulse rounded-full bg-pink" aria-hidden />
          Waiting for Mollie to confirm your payment…
        </p>
      );
    case "failed":
      return (
        <div className="flex flex-col gap-4">
          <p className="max-w-full break-words font-[family-name:var(--font-display)] text-[clamp(1.6rem,7vw,1.875rem)] font-extrabold italic text-ink">
            This payment didn’t go through.
          </p>
          <Link href="/me" className="sk-link text-lg">
            Back to your projects
          </Link>
        </div>
      );
    case "active":
      return (
        <div className="flex flex-col gap-10">
          <div ref={countdownRef}>
            <p className="font-[family-name:var(--font-display)] text-sm font-extrabold uppercase tracking-widest text-pink">
              Reviving
            </p>
            <BigCountdown deadlineAt={stake.deadlineAt} />
            <p className="mt-3 text-muted">Ship before the deadline and the €5 comes back.</p>
          </div>
          <div ref={reportRef} className="flex w-full min-w-0 flex-col gap-6">
            {writing ? (
              <p className="font-[family-name:var(--font-display)] text-[clamp(1.15rem,4.5vw,1.35rem)] font-extrabold italic text-accent">
                The Reviewer (gpt-5.5) is writing your finishing plan…
              </p>
            ) : null}
            {report ? <ReportView report={report} /> : <p className="text-muted">The Reviewer report isn’t on this project yet.</p>}
          </div>
          <ShipForm stakeId={stake.id} onShipped={onShipped} />
        </div>
      );
    case "shipped":
    case "refunded":
      return (
        <Celebration stake={stake} refundWarning={stake.status === "shipped" ? refundWarning : null} onRetry={onRetry} retrying={retrying} />
      );
    case "missed":
      return (
        <div className="flex flex-col gap-4">
          <p className="max-w-full break-words font-[family-name:var(--font-display)] text-[clamp(1.75rem,8vw,2.25rem)] font-extrabold italic text-ink">
            Missed. €5 went to the pot.
          </p>
          <Link href="/me" className="sk-link text-lg">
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

function playWhenReady(el: HTMLElement, run: (target: HTMLElement) => void): () => void {
  let tries = 0;
  const id = window.setInterval(() => {
    tries += 1;
    if (window.SakugaFX) {
      window.clearInterval(id);
      run(el);
    } else if (tries > 20) {
      window.clearInterval(id);
    }
  }, 150);
  return () => window.clearInterval(id);
}

export default function StakePage() {
  const params = useParams();
  const rawId = params.id;
  const id = typeof rawId === "string" ? rawId : Array.isArray(rawId) ? rawId[0] ?? "" : "";

  const [detail, setDetail] = useState<StakeDetailResponse | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [refundWarning, setRefundWarning] = useState<string | null>(null);
  const [retrying, setRetrying] = useState(false);
  const countdownRef = useRef<HTMLDivElement>(null);
  const celebrateRef = useRef<HTMLDivElement>(null);
  const reportRef = useRef<HTMLDivElement>(null);
  const prevStatus = useRef<string | null>(null);
  const prevDeep = useRef<boolean | null>(null);
  const gogoPlayed = useRef(false);
  const [writing, setWriting] = useState(false);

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

  useEffect(() => {
    const status = detail?.stake.status ?? null;
    const previous = prevStatus.current;
    prevStatus.current = status;
    if (previous === "pending" && status === "active") {
      const el = countdownRef.current;
      if (!el) return;
      const scale = Math.min(1, window.innerWidth / 800);
      return playWhenReady(el, (target) => {
        fxBurstAt(target, { r: Math.round(120 * scale) });
        fxSfxAt(target, "don");
      });
    }
    if (status === "refunded" && previous !== "refunded" && previous !== null) {
      const el = celebrateRef.current;
      if (!el) return;
      const scale = Math.min(1, window.innerWidth / 800);
      return playWhenReady(el, (target) => {
        fxBurstAt(target, { r: Math.round(150 * scale) });
        fxSfxAt(target, "don");
        fxPuffAt(target);
      });
    }
    return undefined;
  }, [detail]);

  useEffect(() => {
    if (!id || detail?.stake.status !== "active" || detail.report?.deep !== false) {
      setWriting(false);
      return;
    }
    setWriting(true);
    let cancelled = false;
    const started = Date.now();
    let timer = 0;
    const tick = () => {
      timer = window.setTimeout(() => {
        void (async () => {
          if (cancelled) return;
          if (Date.now() - started > 90_000) {
            setWriting(false);
            return;
          }
          try {
            const next = await api.stake(id);
            if (cancelled) return;
            setDetail(next);
            if (next.stake.status === "active" && next.report?.deep === false && Date.now() - started < 90_000) {
              tick();
              return;
            }
            setWriting(false);
          } catch {
            if (!cancelled && Date.now() - started < 90_000) tick();
          }
        })();
      }, 3000);
    };
    tick();
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [id, detail?.stake.status, detail?.report?.deep]);

  useEffect(() => {
    const deep = detail?.report?.deep ?? null;
    const previous = prevDeep.current;
    prevDeep.current = deep;
    if (previous === false && deep === true) {
      const el = reportRef.current;
      if (!el) return;
      const scale = Math.min(1, window.innerWidth / 800);
      return playWhenReady(el, (target) => {
        fxBurstAt(target, { r: Math.round(100 * scale) });
        fxSfxAt(target, "kachi");
      });
    }
    return undefined;
  }, [detail]);

  useEffect(() => {
    if (gogoPlayed.current || detail?.stake.status !== "active") return;
    const el = countdownRef.current;
    if (!el) return;
    gogoPlayed.current = true;
    return playWhenReady(el, (target) => fxSfxAt(target, "gogo"));
  }, [detail]);

  function onShipped(next: StakeDetailResponse, refundId: string | null) {
    setDetail(next);
    setRefundWarning(refundId ? null : "Mollie refund did not complete. The stake stays shipped.");
  }

  async function retryRefund() {
    if (!detail?.stake.demoUrl) {
      setRefundWarning("No demo URL on this stake, so the refund can’t be retried from here.");
      return;
    }
    setRetrying(true);
    try {
      const result = await api.shipStake(detail.stake.id, { demoUrl: detail.stake.demoUrl });
      const next = await api.stake(detail.stake.id);
      onShipped(next, result.refundId);
    } catch (err) {
      setRefundWarning(err instanceof ApiRequestError ? err.message : "Could not retry the refund.");
    } finally {
      setRetrying(false);
    }
  }

  const title = detail?.project.title ?? "Stake";

  return (
    <main className="stake-mobile mx-auto flex min-h-screen w-full max-w-2xl min-w-0 flex-col gap-8 overflow-x-hidden px-[max(1rem,env(safe-area-inset-left))] pr-[max(1rem,env(safe-area-inset-right))] pt-[max(1.5rem,env(safe-area-inset-top))] pb-[max(2.5rem,env(safe-area-inset-bottom))] text-ink sm:px-6">
      <style>{`
        .stake-mobile sakuga-button { max-width: 100%; }
        @media (max-width: 639px) {
          .stake-mobile sakuga-button.stake-host {
            display: block !important;
            width: 100%;
          }
          .stake-mobile sakuga-button.stake-host::part(button) {
            width: 100%;
            min-height: 44px;
            box-sizing: border-box;
          }
        }
      `}</style>
      <SakugaScripts names={["button"]} />
      <header className="min-w-0">
        <p className="font-[family-name:var(--font-display)] text-sm font-extrabold uppercase tracking-widest text-accent">
          Stake to revive
        </p>
        <h1 className="mt-2 max-w-full break-words font-[family-name:var(--font-display)] text-[clamp(2rem,8vw,3rem)] font-extrabold italic leading-none text-ink">
          {title}
        </h1>
        {detail ? (
          <p className="mt-3 text-muted">
            €{(detail.stake.amountCents / 100).toFixed(0)} · {detail.stake.deadlineDays} days
          </p>
        ) : null}
      </header>

      {!id ? <p className="text-muted">Missing stake.</p> : null}
      {id && !detail && !loadError ? <p className="text-muted">Loading stake…</p> : null}
      {loadError && !detail ? (
        <div className="flex flex-col gap-3">
          <p className="font-semibold italic text-pink">{loadError}</p>
          <Link href="/me" className="sk-link">
            Back to your projects
          </Link>
        </div>
      ) : null}
      <div ref={celebrateRef}>
        {detail ? (
          <StakeView
            detail={detail}
            refundWarning={refundWarning}
            writing={writing}
            onShipped={onShipped}
            onRetry={() => void retryRefund()}
            retrying={retrying}
            countdownRef={countdownRef}
            reportRef={reportRef}
          />
        ) : null}
      </div>
    </main>
  );
}
