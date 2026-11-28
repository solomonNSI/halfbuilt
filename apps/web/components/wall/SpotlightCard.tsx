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
  meetup_requested: "LOOKING FOR A TWIN",
  meetup_accepted: "MEET AT THE WALL",
  building_together: "BUILDING TOGETHER",
};

const STAGE_PILL: Record<Stage, string> = {
  idea: "border-muted text-fg",
  mvp: "border-muted text-fg",
  stalled: "border-muted text-muted",
  shipped: "border-muted text-fg",
};

export type SpotlightView =
  | { type: "event"; item: SpotlightItem }
  | { type: "empty" }
  | {
      type: "seed";
      login: string;
      avatarUrl: string | null;
      title: string;
      stage: Stage | null;
      oneLiner: string | null;
      nodeId: string;
    }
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
  if (spotlight.type === "empty") {
    return <EmptyRoomCard />;
  }

  if (spotlight.type === "seed") {
    return (
      <CardBody
        file="seed.project"
        tag="SEED"
        login={spotlight.login}
        avatarUrl={spotlight.avatarUrl}
        kicker="SEED"
        title={spotlight.title}
        stage={spotlight.stage}
        oneLiner={spotlight.oneLiner}
        twinLabels={[]}
        deadlineAt={null}
        isSeed
        quiet
      />
    );
  }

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
  if (item.meetup && item.kind === "meetup_requested") {
    return <MeetRequestCard item={item} />;
  }
  if (item.meetup && (item.kind === "meetup_accepted" || item.kind === "building_together")) {
    return <MeetCard item={item} />;
  }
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
      markShipped={item.kind === "shipped"}
      isSeed={item.user.isSeed || Boolean(item.project?.isSeed)}
    />
  );
}

function EmptyRoomCard() {
  return (
    <TermWindow file="room.empty" tag="IDLE" className="w-full" bodyClassName="p-8 md:p-10">
      <p className="font-mono text-4xl leading-[1.3] text-fg md:text-5xl">
        The wall is empty. Be the first: type your GitHub username at{" "}
        <span className="text-accent">halfbuilt.solomon.wtf</span>
      </p>
    </TermWindow>
  );
}

function MeetRequestCard({ item }: { item: SpotlightItem }) {
  const meetup = item.meetup;
  if (!meetup) return null;
  const mine = item.project?.title ?? "untitled";
  return (
    <TermWindow file="meet.request" tag="REQUESTED" className="wall-slam w-full" bodyClassName="p-8 md:p-10">
      <Kicker>{KICKER.meetup_requested}</Kicker>
      <div className="mt-6 flex items-center justify-center gap-5">
        <WallAvatar src={item.user.avatarUrl} login={item.user.login} />
        <span className="flex items-center gap-2 text-fg" aria-hidden>
          <span className="h-0 w-8 border-t-4 border-dashed border-fg md:w-12" />
          <span className={`${DISPLAY} text-5xl md:text-6xl`}>↔</span>
          <span className="h-0 w-8 border-t-4 border-dashed border-fg md:w-12" />
        </span>
        <WallAvatar src={meetup.partner.avatarUrl} login={meetup.partner.login} />
      </div>
      <p className="mt-6 text-center font-mono text-4xl leading-[1.3] text-fg md:text-5xl">
        @{item.user.login} is looking for <span className="text-accent">@{meetup.partner.login}</span> — meet at the
        wall.
      </p>
      <p className="mt-4 text-center font-mono text-2xl text-fg">
        {mine} · {meetup.partnerProject.title}
      </p>
      <p className="mt-6 text-center font-mono text-[2.5rem] leading-[1.3] text-fg">{meetup.prompt}</p>
    </TermWindow>
  );
}

function MeetCard({ item }: { item: SpotlightItem }) {
  const meetup = item.meetup;
  if (!meetup) return null;
  const together = item.kind === "building_together";
  const mine = item.project?.title ?? "untitled";
  return (
    <TermWindow file="meet.now" tag={together ? "BUILDING" : "ACCEPTED"} className="wall-slam w-full" bodyClassName="p-8 md:p-10">
      <Kicker>{together ? "BUILDING TOGETHER" : "MEET AT THE WALL"}</Kicker>
      <div className="mt-6 flex items-center justify-center gap-6">
        <WallAvatar src={item.user.avatarUrl} login={item.user.login} />
        <span className={`${DISPLAY} text-6xl text-fg md:text-7xl`} aria-hidden>
          ↔
        </span>
        <WallAvatar src={meetup.partner.avatarUrl} login={meetup.partner.login} />
      </div>
      <h2 className={`${DISPLAY} mt-6 text-center text-5xl text-fg md:text-7xl`}>
        @{item.user.login} × @{meetup.partner.login}
      </h2>
      <p className="mt-4 text-center font-mono text-2xl text-fg">
        {mine} · {meetup.partnerProject.title}
      </p>
      <p className="mt-8 text-center font-mono text-[2.5rem] leading-[1.3] text-accent min-[1280px]:text-5xl">
        {meetup.prompt}
      </p>
    </TermWindow>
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
  markShipped,
  isSeed,
  quiet,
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
  markShipped?: boolean;
  isSeed: boolean;
  quiet?: boolean;
}) {
  return (
    <TermWindow file={file} tag={tag} className={quiet ? "w-full" : "wall-slam w-full"} bodyClassName="p-8 md:p-10">
      <Kicker>{kicker}</Kicker>
      <div className="mt-5 flex items-center gap-5">
        <WallAvatar src={avatarUrl} login={login} />
        <p className="font-mono text-3xl text-fg">@{login}</p>
      </div>
      <h2 className={`${DISPLAY} mt-6 text-5xl text-fg md:text-7xl`}>{title}</h2>
      <div className="mt-5 flex flex-wrap items-center gap-3">
        {markShipped ? (
          <span className="border border-muted px-3 py-1 font-mono text-xl uppercase tracking-wide text-accent">
            SHIPPED
          </span>
        ) : null}
        {stage && !(markShipped && stage === "shipped") ? (
          <span className={`border px-3 py-1 font-mono text-xl ${STAGE_PILL[stage]}`}>{stage}</span>
        ) : stage ? null : (
          <span className="border border-muted px-3 py-1 font-mono text-xl text-muted">no project</span>
        )}
        {isSeed ? (
          <span className="border border-dashed border-muted px-3 py-1 font-mono text-xl text-fg">seed</span>
        ) : null}
        {twinLabels.map((label) => (
          <span key={label} className="border border-muted px-3 py-1 font-mono text-xl text-fg">
            {label}
          </span>
        ))}
      </div>
      {oneLiner ? (
        <div className="mt-7 border border-line bg-bg px-6 py-5">
          <Kicker>REVIEWER</Kicker>
          <p className="mt-3 font-mono text-[2.5rem] leading-[1.3] text-fg">&ldquo;{oneLiner}&rdquo;</p>
        </div>
      ) : null}
      {deadlineAt && countdownLarge && !markShipped ? (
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
  return <p className={`${DISPLAY} mt-6 text-4xl text-fg`}>{text}</p>;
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
