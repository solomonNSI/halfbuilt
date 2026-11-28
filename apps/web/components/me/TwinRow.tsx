"use client";

import type { Meetup, Twin } from "@halfbuilt/shared";
import Link from "next/link";
import { useRef, useState } from "react";
import { api, ApiRequestError } from "@/lib/api";
import { Avatar } from "@/components/ui/Avatar";
import { Countdown } from "@/components/ui/Countdown";
import { Pill } from "@/components/ui/Pill";
import { SkCard } from "@/components/sakuga/SkCard";
import { fxSfxAt } from "@/components/sakuga/fx";

export function TwinRow({
  twin,
  index = 0,
  className = "",
  mockMode = false,
  meetup,
  onMeetupChange,
  onMeetError,
}: {
  twin: Twin;
  index?: number;
  className?: string;
  mockMode?: boolean;
  meetup?: Meetup;
  onMeetupChange?: (meetup: Meetup) => void;
  onMeetError?: (message: string) => void;
}) {
  const reviving = twin.theirs.activeStake?.status === "active";
  const stakeHref = mockMode
    ? `/me?mock=1&stake=${encodeURIComponent(twin.mine.id)}`
    : `/me?stake=${encodeURIComponent(twin.mine.id)}`;
  const [busy, setBusy] = useState(false);
  const meetBtnRef = useRef<HTMLDivElement>(null);

  const inRoom = twin.theirOwner.inRoom;
  const outgoingPending = meetup?.direction === "outgoing" && meetup.status === "requested";
  const incomingPending = meetup?.direction === "incoming" && meetup.status === "requested";
  const hasActiveMeet = meetup && meetup.status !== "declined" && meetup.status !== "requested";

  async function requestMeet() {
    if (!inRoom || meetup) return;
    setBusy(true);
    try {
      if (mockMode) {
        const mockMeet: Meetup = {
          id: `mock-meet-${twin.edgeId}`,
          status: "requested",
          direction: "outgoing",
          fromUser: {
            id: twin.mine.userId,
            login: twin.mine.ownerLogin,
            name: null,
            avatarUrl: null,
            isSeed: false,
            verified: true,
            inRoom: true,
          },
          toUser: twin.theirOwner,
          fromProject: twin.mine,
          toProject: twin.theirs,
          prompt: twin.whyTalk ?? "Compare where you both stalled and what still works.",
          createdAt: new Date().toISOString(),
          acceptedAt: null,
          metAt: null,
        };
        onMeetupChange?.(mockMeet);
        if (meetBtnRef.current) {
          fxSfxAt(meetBtnRef.current, "pon");
        }
        return;
      }
      const res = await api.createMeetup({
        myProjectId: twin.mine.id,
        theirProjectId: twin.theirs.id,
      });
      onMeetupChange?.(res.meetup);
      if (meetBtnRef.current) {
        fxSfxAt(meetBtnRef.current, "pon");
      }
    } catch (err) {
      if (err instanceof ApiRequestError && err.code === "CONFLICT") {
        onMeetError?.("They haven't joined the room yet — share the QR.");
      } else if (err instanceof ApiRequestError && err.status === 501) {
        onMeetError?.("Meet at the wall is rolling out — try again in a moment.");
      } else {
        onMeetError?.(err instanceof Error ? err.message : "Could not send meet request");
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <SkCard
      className={`sk-card-enter ${className}`}
      style={{ animationDelay: `${Math.min(index, 12) * 55}ms` }}
      filename="twin.match"
      tag="REVIEWER"
    >
      <h3 className="sk-display break-words text-[clamp(1.1rem,4vw,1.35rem)]">
        <span className="text-fg">{twin.label}</span>
      </h3>
      {twin.whyTalk ? (
        <p className="mt-2 text-sm leading-relaxed text-muted">{twin.whyTalk}</p>
      ) : null}

      <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div className="border border-line bg-bg p-3">
          <p className="text-[10px] font-bold uppercase tracking-widest text-accent">Yours</p>
          <p className="mt-1.5 break-words text-sm text-fg">
            <span className="font-bold">{twin.mine.title}</span>
            {twin.mine.purpose ? <span className="text-muted"> — {twin.mine.purpose}</span> : null}
          </p>
          {twin.mine.stage ? (
            <div className="mt-2">
              <Pill variant={twin.mine.stage}>yours · {twin.mine.stage}</Pill>
            </div>
          ) : null}
        </div>
        <div className="border border-line bg-bg p-3">
          <p className="text-[10px] font-bold uppercase tracking-widest text-soft">Theirs</p>
          <p className="mt-1.5 break-words text-sm text-fg">
            <span className="font-bold break-all">
              {twin.theirOwner.login}/{twin.theirs.title}
            </span>
            {twin.theirs.purpose ? <span className="text-muted"> — {twin.theirs.purpose}</span> : null}
          </p>
          {twin.theirs.stage ? (
            <div className="mt-2">
              <Pill variant={twin.theirs.stage}>theirs · {twin.theirs.stage}</Pill>
            </div>
          ) : null}
        </div>
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-2">
        {twin.theirs.isSeed ? <Pill variant="seed">seed</Pill> : null}
        {reviving && twin.theirs.activeStake ? (
          <>
            <Pill variant="reviving">reviving</Pill>
            <Countdown deadlineAt={twin.theirs.activeStake.deadlineAt} />
          </>
        ) : null}
      </div>

      <div ref={meetBtnRef} className="mt-4 flex w-full flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center">
        {outgoingPending ? (
          <p className="text-sm text-muted">Request sent — waiting for @{twin.theirOwner.login}</p>
        ) : incomingPending ? (
          <p className="text-sm text-accent">They want to meet — check the panel above.</p>
        ) : hasActiveMeet ? null : (
          <button
            type="button"
            className="join-link w-full justify-center disabled:cursor-not-allowed disabled:opacity-45 sm:w-auto"
            disabled={busy || !inRoom}
            title={!inRoom ? "Not in the room yet" : undefined}
            onClick={() => void requestMeet()}
          >
            {busy ? "Sending…" : "Meet at the wall →"}
          </button>
        )}
        {!inRoom && !outgoingPending ? (
          <p className="text-xs text-muted">Not in the room yet</p>
        ) : null}
        <Link href={stakeHref} className="join-link-alt w-full justify-center sm:w-auto">
          Revive your half →
        </Link>
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-x-3 gap-y-2 border-t border-dashed border-line pt-4">
        <Avatar src={twin.theirOwner.avatarUrl} login={twin.theirOwner.login} size="sm" />
        <Link
          href={`https://github.com/${twin.theirOwner.login}`}
          className="sk-link text-sm"
          target="_blank"
          rel="noreferrer"
        >
          @{twin.theirOwner.login}
        </Link>
        {twin.theirs.url ? (
          <Link href={twin.theirs.url} className="text-sm font-bold text-muted hover:text-accent" target="_blank" rel="noreferrer">
            repo →
          </Link>
        ) : null}
      </div>
    </SkCard>
  );
}