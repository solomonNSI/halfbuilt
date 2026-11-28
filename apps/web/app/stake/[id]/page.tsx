"use client";

import type { ProjectReport, StakeDetailResponse, StakeSummary, UserPublic } from "@halfbuilt/shared";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useRef, useState, type FormEvent, type ReactNode, type RefObject } from "react";
import { SakugaScripts } from "@/components/sakuga/SakugaScripts";
import { SkCard } from "@/components/sakuga/SkCard";
import { applyPitchPalette, fxBurstAt, fxPuffAt, fxSfxAt } from "@/components/sakuga/fx";
import { simulateMiss } from "@/components/stake/simulate-miss";
import { TwinsAtStake } from "@/components/stake/TwinsAtStake";
import { TopNav } from "@/components/ui/TopNav";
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
    <p className="sk-display max-w-full text-[clamp(1.75rem,9vw,3.75rem)]">
      {days}d {pad(hours)}:{pad(minutes)}:{pad(seconds)}
    </p>
  );
}

function MissedHeadline({ login }: { login: string | null }) {
  if (login) {
    return (
      <>
        Missed. <span className="sk-lime">@{login}</span> takes your €5.
      </>
    );
  }
  return (
    <>
      Missed. €5 goes to the <span className="sk-lime">room pot.</span>
    </>
  );
}

function Eyebrow({ children }: { children: ReactNode }) {
  return (
    <p className="font-[family-name:var(--font-display)] text-xs font-extrabold uppercase tracking-widest text-muted">
      {children}
    </p>
  );
}

function formatRelativeAgo(iso: string): string {
  const sec = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 1000));
  if (sec < 60) return `${sec} sec ago`;
  const min = Math.floor(sec / 60);
  if (min < 60) return `${min} min ago`;
  const hrs = Math.floor(min / 60);
  if (hrs < 48) return `${hrs} hr${hrs === 1 ? "" : "s"} ago`;
  const days = Math.floor(hrs / 24);
  return `${days} day${days === 1 ? "" : "s"} ago`;
}

function ShipLiveChecks({
  pushDetected,
  pushedAt,
  repoFullName,
  checklistRef,
}: {
  pushDetected: boolean | null | undefined;
  pushedAt: string | null | undefined;
  repoFullName: string | null;
  checklistRef: RefObject<HTMLDivElement | null>;
}) {
  const [, setTick] = useState(0);

  useEffect(() => {
    if (pushDetected !== true || !pushedAt) return;
    const id = window.setInterval(() => setTick((n) => n + 1), 30_000);
    return () => window.clearInterval(id);
  }, [pushDetected, pushedAt]);

  const repoLabel = repoFullName ?? "your repo";

  return (
    <div ref={checklistRef}>
      <ul className="flex flex-col gap-3 border border-line bg-bg/40 px-3 py-3 text-sm">
      <li className="flex items-start gap-3">
        {pushDetected === null ? (
          <span className="mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full border border-muted/60" aria-hidden />
        ) : pushDetected ? (
          <span className="mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full bg-[#c3fa36]" aria-hidden />
        ) : (
          <span
            className="mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full border border-[#a2a69a] animate-pulse"
            aria-hidden
          />
        )}
        <span className="min-w-0">
          <span className="text-[#f0f1e9]">New push to {repoLabel}</span>
          {pushDetected === null ? (
            <span className="mt-0.5 block text-[#a2a69a]">No repo to check — unpushed project</span>
          ) : pushDetected ? (
            <span className="mt-0.5 block text-[#c3fa36]">
              New push detected{pushedAt ? ` · ${formatRelativeAgo(pushedAt)}` : ""}
            </span>
          ) : (
            <span className="mt-0.5 block text-[#a2a69a]">Waiting for a new push…</span>
          )}
        </span>
      </li>
      <li className="flex items-start gap-3 text-[#a2a69a]">
        <span className="mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full border border-[#a2a69a]/70" aria-hidden />
        <span className="min-w-0">
          <span className="text-[#f0f1e9]">Demo URL responds</span>
          <span className="mt-0.5 block">Checked when you submit</span>
        </span>
      </li>
      </ul>
    </div>
  );
}

function ReportView({ report }: { report: ProjectReport }) {
  return (
    <section className="flex w-full min-w-0 flex-col gap-8">
      <div>
        <Eyebrow>Why it died</Eyebrow>
        <p className="sk-prose mt-2 border-l border-line pl-4">{report.whyItDied}</p>
      </div>

      <div>
        <Eyebrow>Missing to finish</Eyebrow>
        <ul className="mt-3 flex flex-col gap-2">
          {report.missingToFinish.map((item) => (
            <li
              key={item}
              className="flex w-full min-w-0 items-start gap-3 break-words border border-line bg-bg px-3 py-2 font-mono text-sm text-fg"
            >
              <span className="mt-0.5 text-muted" aria-hidden>
                ☐
              </span>
              <span>{item}</span>
            </li>
          ))}
        </ul>
      </div>

      <div>
        <Eyebrow>Finishing plan</Eyebrow>
        <ol className="mt-3 list-decimal space-y-2 pl-5 font-mono text-sm text-fg">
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
      <p className="font-mono text-sm text-fg">{report.purpose}</p>
    </section>
  );
}

function ShipForm({
  stakeId,
  pushDetected,
  pushedAt,
  repoFullName,
  checklistRef,
  onShipped,
}: {
  stakeId: string;
  pushDetected: boolean | null | undefined;
  pushedAt: string | null | undefined;
  repoFullName: string | null;
  checklistRef: RefObject<HTMLDivElement | null>;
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
      buttonRef.current?.done?.();
      const detail = await api.stake(stakeId);
      onShipped(detail, result.refundId);
    } catch (err) {
      setError(err instanceof ApiRequestError ? err.message : "Could not ship.");
      setBusy(false);
    }
  }

  return (
    <SkCard className="w-full max-w-full" filename="ship.check" tag="Demo fork">
      <form onSubmit={(event) => void onSubmit(event)} className="flex flex-col gap-4">
        <p className="sk-display text-[clamp(1.6rem,6vw,2.2rem)]">
          Ship it. <span className="sk-lime">Or miss.</span>
        </p>
        <ShipLiveChecks
          pushDetected={pushDetected}
          pushedAt={pushedAt}
          repoFullName={repoFullName}
          checklistRef={checklistRef}
        />
        <label htmlFor="demo-url" className="font-mono text-xs uppercase tracking-[0.12em] text-muted">
          Demo URL
        </label>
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
        {error ? <p className="sk-error">{error}</p> : null}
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
    <SkCard filename="mollie / test receipt" tag="Settled">
      <div className="flex flex-col gap-4">
      <p className="sk-display max-w-full text-[clamp(1.8rem,8vw,2.6rem)]">
        You <span className="sk-lime">shipped.</span>
      </p>
      <p className="font-mono text-sm text-muted">€5.00 refunded via Mollie (test mode)</p>
      {refundWarning ? <p className="sk-error">{refundWarning}</p> : null}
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
    </SkCard>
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
  shipCheckRef,
  rehearsing,
  rehearseError,
  onRehearse,
}: {
  detail: StakeDetailResponse;
  refundWarning: string | null;
  writing: boolean;
  onShipped: (detail: StakeDetailResponse, refundId: string | null) => void;
  onRetry: () => void;
  retrying: boolean;
  countdownRef: RefObject<HTMLDivElement | null>;
  reportRef: RefObject<HTMLDivElement | null>;
  shipCheckRef: RefObject<HTMLDivElement | null>;
  rehearsing: boolean;
  rehearseError: string | null;
  onRehearse: () => void;
}) {
  const { stake, report } = detail;

  switch (stake.status) {
    case "pending":
      return (
        <p className="flex items-start gap-3 break-words font-mono text-base text-fg">
          <span className="mt-1 inline-block h-2.5 w-2.5 shrink-0 animate-pulse bg-muted" aria-hidden />
          Waiting for Mollie to confirm your payment…
        </p>
      );
    case "failed":
      return (
        <div className="flex flex-col gap-4">
          <p className="sk-display max-w-full break-words text-[clamp(1.6rem,7vw,2rem)]">Payment failed.</p>
          <Link href="/me" className="sk-link text-lg">
            Back to your projects
          </Link>
        </div>
      );
    case "active":
      return (
        <div className="flex flex-col gap-10">
          <div ref={countdownRef}>
            <p className="font-mono text-sm text-muted">Reviving</p>
            <BigCountdown deadlineAt={stake.deadlineAt} />
            <p className="mt-3 text-muted">Ship before the deadline and the €5 comes back.</p>
          </div>
          <TwinsAtStake
            twins={detail.twinsAtStake ?? []}
            busy={rehearsing}
            error={rehearseError}
            onRehearse={onRehearse}
          />
          <div ref={reportRef} className="min-w-0 w-full">
            <SkCard filename="reviewer / full report" tag="Mollie test">
              {writing ? (
                <p className="sk-body mb-4 text-muted">The Reviewer is writing your finishing plan…</p>
              ) : null}
              {report ? <ReportView report={report} /> : <p className="font-mono text-sm text-muted">The Reviewer report isn’t on this project yet.</p>}
            </SkCard>
          </div>
          <ShipForm
            stakeId={stake.id}
            pushDetected={detail.pushDetected}
            pushedAt={detail.pushedAt}
            repoFullName={detail.project.repoFullName}
            checklistRef={shipCheckRef}
            onShipped={onShipped}
          />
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
          <p className="sk-display max-w-full break-words text-[clamp(1.8rem,8vw,2.6rem)]">
            <MissedHeadline login={detail.forfeitTo?.login ?? null} />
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
  const shipCheckRef = useRef<HTMLDivElement>(null);
  const headlineRef = useRef<HTMLHeadingElement>(null);
  const prevPushDetected = useRef<boolean | null | undefined>(undefined);
  const rehearsingRef = useRef(false);
  const [rehearsing, setRehearsing] = useState(false);
  const [rehearseError, setRehearseError] = useState<string | null>(null);
  const prevStatus = useRef<string | null>(null);
  const prevDeep = useRef<boolean | null>(null);
  const gogoPlayed = useRef(false);
  const [writing, setWriting] = useState(false);
  const [viewer, setViewer] = useState<UserPublic | null>(null);

  useEffect(() => {
    void api
      .me()
      .then((me) => setViewer(me.user))
      .catch(() => setViewer(null));
  }, []);

  async function handleLogout() {
    await api.logout().catch(() => undefined);
    window.location.href = "/";
  }

  useEffect(() => {
    let tries = 0;
    const id = window.setInterval(() => {
      tries += 1;
      if (applyPitchPalette() || tries > 24) window.clearInterval(id);
    }, 150);
    return () => window.clearInterval(id);
  }, []);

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
    if (!id || detail?.stake.status !== "active") return;
    let cancelled = false;
    const poll = () => {
      void api
        .stake(id)
        .then((next) => {
          if (!cancelled) setDetail(next);
        })
        .catch(() => undefined);
    };
    const interval = window.setInterval(poll, 5000);
    return () => {
      cancelled = true;
      window.clearInterval(interval);
    };
  }, [id, detail?.stake.status]);

  useEffect(() => {
    const current = detail?.pushDetected;
    const previous = prevPushDetected.current;
    prevPushDetected.current = current;
    if (current !== true || previous === true || previous === undefined) return;
    const el = shipCheckRef.current;
    if (!el) return;
    return playWhenReady(el, (target) => fxSfxAt(target, "kachi"));
  }, [detail?.pushDetected]);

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
    if (detail?.stake.status !== "missed") return;
    const el = headlineRef.current;
    if (!el) return;
    const scale = Math.min(1, window.innerWidth / 800);
    return playWhenReady(el, (target) => {
      if (!window.SakugaFX) return;
      fxSfxAt(target, "zuza");
      fxBurstAt(target, { r: Math.round(140 * scale) });
    });
  }, [detail?.stake.status]);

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

  async function rehearseMiss() {
    if (!detail || rehearsingRef.current) return;
    if (!window.confirm("Skip to the missed deadline? This stake will be marked missed.")) return;
    rehearsingRef.current = true;
    setRehearsing(true);
    setRehearseError(null);
    try {
      const missed = await simulateMiss(detail.stake.id);
      setDetail(missed);
      try {
        setDetail(await api.stake(detail.stake.id));
      } catch {
        // The missed stake is already on screen.
      }
    } catch (err) {
      setRehearseError(err instanceof ApiRequestError ? err.message : "Could not skip the deadline.");
    } finally {
      rehearsingRef.current = false;
      setRehearsing(false);
    }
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
    <main className="stake-mobile mx-auto flex min-h-screen w-full max-w-2xl min-w-0 flex-col gap-8 overflow-x-hidden px-[max(1rem,env(safe-area-inset-left))] pr-[max(1rem,env(safe-area-inset-right))] pt-[max(1.5rem,env(safe-area-inset-top))] pb-[max(2.5rem,env(safe-area-inset-bottom))] font-mono text-fg sm:px-6">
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
      <TopNav user={viewer} onLogout={() => void handleLogout()} />
      <header className="min-w-0">
        <p className="sk-kicker">Stake to revive</p>
        <h1 ref={headlineRef} className="sk-display max-w-full break-words text-[clamp(2rem,8vw,3.25rem)]">
          {detail?.stake.status === "active" ? (
            <>
              Back from the <span className="sk-lime">dead.</span>
            </>
          ) : detail?.stake.status === "shipped" || detail?.stake.status === "refunded" ? (
            <>
              You <span className="sk-lime">shipped.</span>
            </>
          ) : detail?.stake.status === "missed" ? (
            <MissedHeadline login={detail.forfeitTo?.login ?? null} />
          ) : (
            <>
              Put €5 on <span className="sk-lime">yourself.</span>
            </>
          )}
        </h1>
        {detail ? (
          <p className="mt-3 font-mono text-sm text-muted">
            {title} · €{(detail.stake.amountCents / 100).toFixed(0)}.00 · {detail.stake.deadlineDays} days
          </p>
        ) : null}
      </header>

      {!id ? <p className="text-muted">Missing stake.</p> : null}
      {id && !detail && !loadError ? <p className="text-muted">Loading stake…</p> : null}
      {loadError && !detail ? (
        <div className="flex flex-col gap-3">
          <p className="sk-error">{loadError}</p>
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
            shipCheckRef={shipCheckRef}
            rehearsing={rehearsing}
            rehearseError={rehearseError}
            onRehearse={() => void rehearseMiss()}
          />
        ) : null}
      </div>
    </main>
  );
}
