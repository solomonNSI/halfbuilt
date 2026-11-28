"use client";

import { useEffect, useState } from "react";
import type { SpotlightItem, Stage } from "@halfbuilt/shared";
import { Avatar } from "@/components/ui/Avatar";
import { Countdown, formatTimeLeft } from "@/components/ui/Countdown";
import { Pill } from "@/components/ui/Pill";

const KIND_LABEL: Record<SpotlightItem["kind"], string> = {
  join: "joined",
  scan_done: "scan complete",
  stake_active: "reviving",
  shipped: "shipped",
  refunded: "refunded",
  missed: "deadline missed",
};

export type SpotlightView =
  | { type: "event"; item: SpotlightItem }
  | {
      type: "reviving";
      login: string;
      avatarUrl: string | null;
      title: string;
      stage: Stage | null;
      oneLiner: string | null;
      twinLabels: string[];
      deadlineAt: string;
    };

type SpotlightCardProps = {
  spotlight: SpotlightView;
};

export function SpotlightCard({ spotlight }: SpotlightCardProps) {
  if (spotlight.type === "reviving") {
    return (
      <CardBody
        login={spotlight.login}
        avatarUrl={spotlight.avatarUrl}
        eyebrow="reviving stake"
        title={spotlight.title}
        stage={spotlight.stage}
        oneLiner={spotlight.oneLiner}
        twinLabels={spotlight.twinLabels}
        deadlineAt={spotlight.deadlineAt}
        countdownLarge
      />
    );
  }

  const { item } = spotlight;
  const title = item.project?.title ?? `@${item.user.login}`;
  return (
    <CardBody
      login={item.user.login}
      avatarUrl={item.user.avatarUrl}
      eyebrow={KIND_LABEL[item.kind]}
      title={title}
      stage={item.project?.stage ?? null}
      oneLiner={item.project?.oneLiner ?? null}
      twinLabels={item.twinLabels}
      deadlineAt={item.stake?.deadlineAt ?? item.project?.activeStake?.deadlineAt ?? null}
      countdownLarge={item.kind === "stake_active" || Boolean(item.project?.activeStake)}
    />
  );
}

function CardBody({
  login,
  avatarUrl,
  eyebrow,
  title,
  stage,
  oneLiner,
  twinLabels,
  deadlineAt,
  countdownLarge,
}: {
  login: string;
  avatarUrl: string | null;
  eyebrow: string;
  title: string;
  stage: Stage | null;
  oneLiner: string | null;
  twinLabels: string[];
  deadlineAt: string | null;
  countdownLarge?: boolean;
}) {
  return (
    <div className="mx-auto w-full max-w-4xl rounded-2xl border border-line bg-panel/95 p-10 shadow-2xl backdrop-blur-sm">
      <div className="flex flex-wrap items-center gap-4">
        <Avatar src={avatarUrl} login={login} size="lg" />
        <div>
          <p className="text-lg text-muted">@{login}</p>
          <p className="text-sm font-medium uppercase tracking-[0.2em] text-accent">{eyebrow}</p>
        </div>
      </div>
      <h2 className="mt-6 text-4xl font-bold tracking-tight text-fg md:text-5xl">{title}</h2>
      <div className="mt-4 flex flex-wrap items-center gap-3">
        {stage ? <Pill variant={stage}>{stage}</Pill> : <Pill variant="muted">no project</Pill>}
        {twinLabels.map((label) => (
          <span
            key={label}
            className="rounded-full border border-accent/30 bg-accent/10 px-4 py-1.5 text-sm font-medium text-accent"
          >
            {label}
          </span>
        ))}
      </div>
      <p className="mt-6 text-sm font-medium uppercase tracking-widest text-muted">Reviewer&apos;s take</p>
      {oneLiner ? <p className="mt-2 text-2xl leading-snug text-fg/90">&ldquo;{oneLiner}&rdquo;</p> : null}
      {deadlineAt && countdownLarge ? (
        <BigCountdown deadlineAt={deadlineAt} />
      ) : deadlineAt ? (
        <div className="mt-4">
          <Countdown deadlineAt={deadlineAt} prefix="deadline" />
        </div>
      ) : null}
    </div>
  );
}

function BigCountdown({ deadlineAt }: { deadlineAt: string }) {
  const [text, setText] = useState(() => formatTimeLeft(deadlineAt));
  useEffect(() => {
    const tick = () => setText(formatTimeLeft(deadlineAt));
    tick();
    const id = window.setInterval(tick, 1000);
    return () => window.clearInterval(id);
  }, [deadlineAt]);
  return (
    <p className="mt-4 font-mono text-6xl font-bold tabular-nums text-reviving md:text-7xl">{text}</p>
  );
}