"use client";

import { STAKE_AMOUNT_CENTS, type ProjectSummary } from "@halfbuilt/shared";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { SakugaScripts } from "@/components/sakuga/SakugaScripts";
import { applyPitchPalette } from "@/components/sakuga/fx";
import { ApiRequestError, api } from "@/lib/api";

const EUROS = (STAKE_AMOUNT_CENTS / 100).toFixed(0);

const HOST_FIT = `
.stake-controls sakuga-button { display: block; max-width: 100%; }
@media (max-width: 639px) {
  .stake-controls sakuga-button { width: 100%; }
  .stake-controls sakuga-button::part(button) {
    width: 100%;
    min-height: 44px;
    box-sizing: border-box;
  }
}
`;

function GithubMark() {
  return (
    <svg width="18" height="18" viewBox="0 0 16 16" aria-hidden className="shrink-0 fill-current">
      <path d="M8 0C3.58 0 0 3.58 0 8a8 8 0 0 0 5.47 7.59c.4.07.55-.17.55-.38v-1.33c-2.22.48-2.69-1.07-2.69-1.07-.36-.93-.89-1.17-.89-1.17-.73-.5.06-.49.06-.49.8.06 1.23.83 1.23.83.72 1.22 1.87.87 2.33.66.07-.52.28-.87.5-1.07-1.77-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82a7.6 7.6 0 0 1 4 0c1.53-1.03 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.28.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48v2.19c0 .21.15.46.55.38A8 8 0 0 0 16 8c0-4.42-3.58-8-8-8Z" />
    </svg>
  );
}

function usePitchPalette() {
  useEffect(() => {
    let tries = 0;
    const id = window.setInterval(() => {
      tries += 1;
      if (applyPitchPalette() || tries > 24) window.clearInterval(id);
    }, 150);
    return () => window.clearInterval(id);
  }, []);
}

/** Compact stake control rendered on /me for each of the user's projects. */
export function StakeButton({ project }: { project: ProjectSummary }) {
  const [days, setDays] = useState<7 | 14>(7);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [connect, setConnect] = useState(false);
  const [hot, setHot] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<SakugaButtonElement>(null);
  usePitchPalette();

  async function stake(nextDays: 7 | 14 = days) {
    setBusy(true);
    setError(null);
    try {
      const res = await api.createStake({ projectId: project.id, deadlineDays: nextDays }, "/me");
      buttonRef.current?.done();
      window.location.href = res.checkoutUrl;
    } catch (err) {
      if (err instanceof ApiRequestError && err.code === "VERIFY_REQUIRED") {
        setConnect(true);
        setBusy(false);
        return;
      }
      if (err instanceof ApiRequestError && err.status === 409) {
        setError("Already reviving");
      } else if (err instanceof ApiRequestError) {
        setError(err.message);
      } else {
        setError("Could not start the stake.");
      }
      setBusy(false);
    }
  }

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get("stake") !== project.id) return;
    const rawDays = params.get("days");
    const picked: 7 | 14 | null = rawDays === "14" ? 14 : rawDays === "7" ? 7 : null;
    if (picked) setDays(picked);
    setHot(true);
    rootRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
    if (!picked || project.scanStatus !== "reviewed" || project.activeStake?.status === "active") return;
    const key = `hb-stake-resume:${project.id}:${picked}`;
    if (sessionStorage.getItem(key)) return;
    sessionStorage.setItem(key, "1");
    void stake(picked);
  }, [project.id, project.scanStatus, project.activeStake?.status]);

  useEffect(() => {
    if (!connect) return;
    const rawDays = new URLSearchParams(window.location.search).get("days");
    const picked: 7 | 14 | null = rawDays === "14" ? 14 : rawDays === "7" ? 7 : null;
    if (!picked) return;
    sessionStorage.removeItem(`hb-stake-resume:${project.id}:${picked}`);
  }, [connect, project.id]);

  function connectGithub() {
    const returnTo = `/me?stake=${project.id}&days=${days}`;
    window.location.href = `/auth/github?returnTo=${encodeURIComponent(returnTo)}`;
  }

  if (project.activeStake?.status === "active") {
    return (
      <div ref={rootRef} className={hot ? "outline outline-1 outline-accent" : undefined}>
        <Link
          href={`/stake/${project.activeStake.id}`}
          className="inline-flex min-h-11 items-center font-[family-name:var(--font-display)] text-lg font-black uppercase leading-none tracking-tight text-accent"
        >
          Reviving
        </Link>
      </div>
    );
  }

  const locked = project.scanStatus !== "reviewed";

  return (
    <div
      ref={rootRef}
      className={`stake-controls sk-terminal w-full min-w-0 max-w-full ${hot ? "outline outline-1 outline-accent" : ""}`}
    >
      <style>{HOST_FIT}</style>
      <SakugaScripts names={["button"]} />
      <div className="panel-head">
        <span className="panel-head-title">
          <span className="panel-head-dot" aria-hidden />
          revival.ticket
        </span>
        <span className="panel-head-tag">Mollie test</span>
      </div>
      <div className="panel-inner flex flex-col gap-4">
        <p className="font-[family-name:var(--font-display)] text-[clamp(1.6rem,6vw,2.1rem)] font-black uppercase leading-[0.9] tracking-tight text-fg">
          Put <span className="text-accent">€5</span> on yourself.
        </p>
        <p className="font-[family-name:var(--font-display)] text-[clamp(2.5rem,10vw,3.25rem)] font-black leading-none text-accent">
          €{EUROS}
          <span className="font-mono text-[0.38em] font-normal text-muted">.00</span>
        </p>
        <p className="font-mono text-[11px] uppercase tracking-[0.12em] text-muted">Finish within</p>
        <div className="grid grid-cols-2 gap-2" role="group" aria-label="Deadline">
          {([7, 14] as const).map((option) => (
            <button
              key={option}
              type="button"
              aria-pressed={days === option}
              disabled={locked || busy}
              onClick={() => setDays(option)}
              className={`min-h-11 border border-line px-2 font-mono text-sm uppercase ${
                days === option ? "bg-accent text-on-accent" : "bg-bg text-fg"
              }`}
            >
              {option} days
            </button>
          ))}
        </div>
        {connect ? (
          <>
            <p className="font-mono text-sm text-muted">GitHub OAuth starts here, when a builder stakes.</p>
            <button
              type="button"
              onClick={connectGithub}
              className="inline-flex min-h-11 w-full items-center justify-center gap-2 border border-accent bg-accent px-3 font-mono text-sm text-on-accent sm:w-auto"
            >
              <GithubMark />
              Connect GitHub
            </button>
          </>
        ) : (
          <>
            <p className="font-mono text-sm text-muted">Refunded automatically when you ship by the deadline.</p>
            <sakuga-button
              ref={buttonRef}
              type="button"
              disabled={busy || locked}
              title={locked ? "Available once the Reviewer finishes." : undefined}
              onClick={() => {
                if (!locked) void stake();
              }}
            >
              {busy ? "Redirecting…" : `Stake €${EUROS} to revive`}
            </sakuga-button>
          </>
        )}
        {error ? <p className="font-mono text-sm text-accent">{error}</p> : null}
      </div>
    </div>
  );
}
