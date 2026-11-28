"use client";

import { STAKE_AMOUNT_CENTS, type ProjectSummary } from "@halfbuilt/shared";
import Link from "next/link";
import { useState } from "react";
import { ApiRequestError, api } from "@/lib/api";

const EUROS = (STAKE_AMOUNT_CENTS / 100).toFixed(0);

/** Compact stake control rendered on /me for each of the user's projects. */
export function StakeButton({ project }: { project: ProjectSummary }) {
  const [days, setDays] = useState<7 | 14>(7);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (project.activeStake?.status === "active") {
    return (
      <Link href={`/stake/${project.activeStake.id}`} className="text-sm font-medium text-reviving hover:underline">
        reviving
      </Link>
    );
  }

  if (project.scanStatus !== "reviewed") {
    return (
      <button
        type="button"
        disabled
        title="Available once the Reviewer finishes."
        className="rounded-md border border-line px-3 py-1.5 text-sm text-muted"
      >
        Stake €{EUROS} to revive
      </button>
    );
  }

  async function stake() {
    setBusy(true);
    setError(null);
    try {
      const res = await api.createStake({ projectId: project.id, deadlineDays: days }, "/me");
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

  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex flex-wrap items-center gap-2">
        <div className="inline-flex rounded-md border border-line p-0.5 text-sm">
          {([7, 14] as const).map((option) => (
            <button
              key={option}
              type="button"
              aria-pressed={days === option}
              onClick={() => setDays(option)}
              className={`rounded px-2 py-1 ${days === option ? "bg-accent font-medium text-bg" : "text-muted"}`}
            >
              {option} days
            </button>
          ))}
        </div>
        <button
          type="button"
          disabled={busy}
          onClick={() => void stake()}
          className="rounded-md bg-accent px-3 py-1.5 text-sm font-semibold text-bg disabled:opacity-60"
        >
          {busy ? "Redirecting…" : `Stake €${EUROS} to revive`}
        </button>
      </div>
      <p className="text-xs text-muted" title="Refunded automatically when you ship by the deadline.">
        Refunded automatically when you ship by the deadline.
      </p>
      {error ? <p className="text-xs text-reviving">{error}</p> : null}
    </div>
  );
}
