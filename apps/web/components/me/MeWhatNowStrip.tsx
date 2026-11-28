"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { formatTimeLeft } from "@/components/ui/Countdown";

type MeWhatNowStripProps = {
  meetDone: boolean;
  stakeDone: boolean;
  activeStakeId: string | null;
  activeStakeDeadline: string | null;
  onScrollTwins: () => void;
  onScrollProjects: () => void;
};

export function MeWhatNowStrip({
  meetDone,
  stakeDone,
  activeStakeId,
  activeStakeDeadline,
  onScrollTwins,
  onScrollProjects,
}: MeWhatNowStripProps) {
  const shipStepActive = stakeDone && !!activeStakeId;

  let current: 1 | 2 | 3 | null = 1;
  if (!meetDone) current = 1;
  else if (!stakeDone) current = 2;
  else if (shipStepActive) current = 3;
  else current = null;

  return (
    <div className="me-steps" aria-label="What now">
      <p className="font-mono text-xs uppercase tracking-[0.14em] text-muted">Now</p>
      <StepRow
        n={1}
        done={meetDone}
        isCurrent={current === 1}
        title="Message a twin"
        detail={meetDone ? "Done — you have a chat open." : "Send a short note from a twin row below."}
        action={
          meetDone ? (
            <span className="me-step-badge">✓</span>
          ) : (
            <button type="button" className={current === 1 ? "join-link text-xs" : "join-link-alt text-xs"} onClick={onScrollTwins}>
              Go to twins →
            </button>
          )
        }
      />
      <StepRow
        n={2}
        done={stakeDone}
        isCurrent={current === 2}
        title="Stake €5 to revive one project"
        detail={stakeDone ? "Done — stake is on the board." : "Pick a project and stake to unlock the report."}
        action={
          stakeDone ? (
            <span className="me-step-badge">✓</span>
          ) : (
            <button type="button" className={current === 2 ? "join-link text-xs" : "join-link-alt text-xs"} onClick={onScrollProjects}>
              Go to projects →
            </button>
          )
        }
      />
      <StepRow
        n={3}
        done={!shipStepActive && stakeDone}
        isCurrent={current === 3}
        title="Ship before your deadline"
        detail={
          shipStepActive && activeStakeDeadline
            ? formatTimeLeft(activeStakeDeadline)
            : stakeDone
              ? "No active deadline right now."
              : "Unlocks after you stake."
        }
        action={
          shipStepActive && activeStakeId ? (
            <Link href={`/stake/${activeStakeId}`} className={current === 3 ? "join-link text-xs" : "join-link-alt text-xs"}>
              Open stake →
            </Link>
          ) : stakeDone && !shipStepActive ? (
            <span className="me-step-badge">✓</span>
          ) : (
            <span className="me-step-badge text-muted">—</span>
          )
        }
      />
    </div>
  );
}

function StepRow({
  n,
  done,
  isCurrent,
  title,
  detail,
  action,
}: {
  n: number;
  done: boolean;
  isCurrent: boolean;
  title: string;
  detail: string;
  action: ReactNode;
}) {
  return (
    <div className={`me-step${done ? " me-step-done" : ""}${isCurrent ? " me-step-current" : ""}`}>
      <span className="me-step-box" aria-hidden>
        {done ? "✓" : ""}
      </span>
      <div className="min-w-0">
        <p className="me-step-title">
          <span className="sr-only">{n}. </span>
          {title}
        </p>
        {isCurrent ? <p className="me-step-detail">{detail}</p> : null}
        {isCurrent ? <div className="mt-2">{action}</div> : null}
      </div>
    </div>
  );
}