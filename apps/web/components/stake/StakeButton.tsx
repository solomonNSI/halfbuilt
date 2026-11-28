"use client";

import { STAKE_AMOUNT_CENTS, type ProjectSummary } from "@halfbuilt/shared";
import Link from "next/link";
import Script from "next/script";
import { createElement, useCallback, useEffect, useRef, useState } from "react";
import { SakugaScripts } from "@/components/sakuga/SakugaScripts";
import { ApiRequestError, api } from "@/lib/api";

const EUROS = (STAKE_AMOUNT_CENTS / 100).toFixed(0);

function DeadlinePick({ days, onChange }: { days: 7 | 14; onChange: (days: 7 | 14) => void }) {
  const ref = useRef<HTMLElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const onPick = () => {
      const value = "value" in el ? String((el as HTMLElement & { value: string }).value) : "";
      if (value === "7" || value === "14") onChange(value === "7" ? 7 : 14);
    };
    el.addEventListener("change", onPick);
    return () => el.removeEventListener("change", onPick);
  }, [onChange]);

  return createElement(
    "sakuga-radio",
    { ref, label: "Deadline", value: String(days) },
    createElement("option", { value: "7" }, "7 days"),
    createElement("option", { value: "14" }, "14 days"),
  );
}

/** Compact stake control rendered on /me for each of the user's projects. */
export function StakeButton({ project }: { project: ProjectSummary }) {
  const [days, setDays] = useState<7 | 14>(7);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const buttonRef = useRef<SakugaButtonElement>(null);
  const pickDays = useCallback((next: 7 | 14) => setDays(next), []);

  if (project.activeStake?.status === "active") {
    return (
      <Link
        href={`/stake/${project.activeStake.id}`}
        className="font-[family-name:var(--font-display)] text-lg font-extrabold italic text-pink"
      >
        reviving
      </Link>
    );
  }

  async function stake() {
    setBusy(true);
    setError(null);
    try {
      const res = await api.createStake({ projectId: project.id, deadlineDays: days }, "/me");
      buttonRef.current?.done();
      window.location.href = res.checkoutUrl;
    } catch (err) {
      if (err instanceof ApiRequestError && err.code === "VERIFY_REQUIRED") {
        window.location.href = err.verifyUrl ?? api.verifyUrl("/me");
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

  const locked = project.scanStatus !== "reviewed";

  return (
    <div className="flex flex-col gap-3">
      <SakugaScripts names={["button"]} />
      <Script src="/sakuga-vfx/radio.js" strategy="afterInteractive" />
      {locked ? null : <DeadlinePick days={days} onChange={pickDays} />}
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
      <p className="text-sm text-muted" title="Refunded automatically when you ship by the deadline.">
        Refunded automatically when you ship by the deadline.
      </p>
      {error ? <p className="font-semibold italic text-pink">{error}</p> : null}
    </div>
  );
}
