"use client";

import { useEffect, useState } from "react";
import type { SpotlightItem, Stage } from "@halfbuilt/shared";
import { formatTimeLeft } from "@/components/ui/Countdown";
import { DISPLAY, Kicker, TermWindow } from "./TermWindow";
import "./wallShow.css";

const KICKER: Record<SpotlightItem["kind"], string> = {
  join: "SPOTLIGHT / NEW BUILDER",
  scan_done: "SPOTLIGHT / SCAN DONE",
  stake_active: "SPOTLIGHT / REVIVING",
  shipped: "SPOTLIGHT / SHIPPED",
  refunded: "SPOTLIGHT / REFUNDED",
  missed: "SPOTLIGHT / MISSED",
  meetup_accepted: "SPOTLIGHT / MEET AT THE WALL",
  building_together: "SPOTLIGHT / BUILDING TOGETHER",
};

const STAGE_PILL: Record<Stage, string> = {
  idea: "border-line text-muted",
  mvp: "border-soft text-fg",
  stalled: "border-track text-muted",
  shipped: "border-accent bg-accent text-[#0b0d0b]",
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
      isSeed: boolean;
    };

type SpotlightCardProps = {
  spotlight: SpotlightView;
};

export function SpotlightCard({ spotlight }: SpotlightCardProps) {
  if (spotlight.type === "reviving") {
    return (
      <CardBody
        file="reviving.ticket"
        tag="MOLLIE TEST"
        login={spotlight.login}
        avatarUrl={spotlight.avatarUrl}
        kicker="SPOTLIGHT / REVIVING"
        title={spotlight.title}
        stage={spotlight.stage}
        oneLiner={spotlight.oneLiner}
        twinLabels={spotlight.twinLabels}
        deadlineAt={spotlight.deadlineAt}
        countdownLarge
        isSeed={spotlight.isSeed}
      />
    );
  }

  const { item } = spotlight;
  const title = item.project?.title ?? `@${item.user.login}`;
  return (
    <CardBody
      file="spotlight.card"
      tag="LIVE"
      login={item.user.login}
      avatarUrl={item.user.avatarUrl}
      kicker={KICKER[item.kind]}
      title={title}
      stage={item.project?.stage ?? null}
      oneLiner={item.project?.oneLiner ?? null}
      twinLabels={item.twinLabels}
      deadlineAt={item.stake?.deadlineAt ?? item.project?.activeStake?.deadlineAt ?? null}
      countdownLarge={item.kind === "stake_active" || Boolean(item.project?.activeStake)}
      isSeed={item.user.isSeed || Boolean(item.project?.isSeed)}
    />
  );
}

function CardBody({
  file,
  tag,
  login,
  avatarUrl,
  kicker,
  title,
  stage,
  oneLiner,
  twinLabels,
  deadlineAt,
  countdownLarge,
  isSeed,
}: {
  file: string;
  tag: string;
  login: string;
  avatarUrl: string | null;
  kicker: string;
  title: string;
  stage: Stage | null;
  oneLiner: string | null;
  twinLabels: string[];
  deadlineAt: string | null;
  countdownLarge?: boolean;
  isSeed: boolean;
}) {
  return (
    <TermWindow file={file} tag={tag} className="wall-slam w-full" bodyClassName="p-8 md:p-10">
      <Kicker>{kicker}</Kicker>
      <div className="mt-5 flex items-center gap-5">
        <WallAvatar src={avatarUrl} login={login} />
        <p className="font-mono text-3xl text-muted">@{login}</p>
      </div>
      <h2 className={`${DISPLAY} mt-6 text-5xl text-fg md:text-7xl`}>{title}</h2>
      <div className="mt-5 flex flex-wrap items-center gap-3">
        {stage ? (
          <span className={`border px-3 py-1 font-mono text-xl uppercase tracking-wide ${STAGE_PILL[stage]}`}>
            {stage}
          </span>
        ) : (
          <span className="border border-line px-3 py-1 font-mono text-xl uppercase tracking-wide text-muted">
            no project
          </span>
        )}
        {isSeed ? (
          <span className="border border-dashed border-fg px-3 py-1 font-mono text-xl uppercase tracking-wide text-fg">
            seed
          </span>
        ) : null}
        {twinLabels.map((label) => (
          <span key={label} className="border border-line px-3 py-1 font-mono text-xl uppercase text-fg">
            {label}
          </span>
        ))}
      </div>
      {oneLiner ? (
        <div className="mt-7 border border-line bg-bg px-6 py-5">
          <Kicker>REVIEWER</Kicker>
          <p className="mt-3 font-mono text-3xl leading-snug text-fg">&ldquo;{oneLiner}&rdquo;</p>
        </div>
      ) : null}
      {deadlineAt && countdownLarge ? (
        <BigCountdown deadlineAt={deadlineAt} />
      ) : deadlineAt ? (
        <DeadlineLine deadlineAt={deadlineAt} />
      ) : null}
    </TermWindow>
  );
}

function WallAvatar({ src, login }: { src: string | null; login: string }) {
  const [failed, setFailed] = useState(false);
  const initials = login.slice(0, 2).toUpperCase();
  if (src && !failed) {
    return (
      <img
        src={src}
        alt=""
        width={96}
        height={96}
        onError={() => setFailed(true)}
        className="h-24 w-24 shrink-0 border border-line object-cover"
      />
    );
  }
  return (
    <div
      className={`${DISPLAY} flex h-24 w-24 shrink-0 items-center justify-center border border-line bg-bg text-3xl text-fg`}
    >
      {initials}
    </div>
  );
}

function BigCountdown({ deadlineAt }: { deadlineAt: string }) {
  const text = useTicker(deadlineAt);
  return <p className={`${DISPLAY} mt-6 text-6xl text-accent md:text-8xl`}>{text}</p>;
}

function DeadlineLine({ deadlineAt }: { deadlineAt: string }) {
  const text = useTicker(deadlineAt);
  return <p className={`${DISPLAY} mt-6 text-4xl text-accent`}>{text}</p>;
}

function useTicker(deadlineAt: string): string {
  const [text, setText] = useState(() => formatTimeLeft(deadlineAt));
  useEffect(() => {
    const tick = () => setText(formatTimeLeft(deadlineAt));
    tick();
    const id = window.setInterval(tick, 1000);
    return () => window.clearInterval(id);
  }, [deadlineAt]);
  return text;
}
