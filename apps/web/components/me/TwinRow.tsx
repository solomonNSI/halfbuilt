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
  canMessage = false,
  ownerView = true,
  focusProjectId,
}: {
  twin: Twin;
  index?: number;
  className?: string;
  mockMode?: boolean;
  meetup?: Meetup;
  onMeetupChange?: (meetup: Meetup) => void;
  onMeetError?: (message: string) => void;
  /** Pro is required to start a chat. */
  canMessage?: boolean;
  /** When false (e.g. /p viewed by a non-owner), hide owner CTAs and relabel sides. */
  ownerView?: boolean;
  focusProjectId?: string;
}) {
  const stakeHref = mockMode
    ? `/me?mock=1&stake=${encodeURIComponent(twin.mine.id)}`
    : `/me?stake=${encodeURIComponent(twin.mine.id)}`;
  const [busy, setBusy] = useState(false);
  const meetBtnRef = useRef<HTMLDivElement>(null);

  const inRoom = twin.theirOwner.inRoom;
  const outgoingPending = meetup?.direction === "outgoing" && meetup.status === "requested";
  const incomingPending = meetup?.direction === "incoming" && meetup.status === "requested";
  const hasActiveMeet = meetup && meetup.status !== "declined" && meetup.status !== "requested";

  const thisProject = (() => {
    if (!focusProjectId) return twin.mine;
    if (twin.mine.id === focusProjectId) return twin.mine;
    if (twin.theirs.id === focusProjectId) return twin.theirs;
    return twin.mine;
  })();
  const twinProject = thisProject.id === twin.mine.id ? twin.theirs : twin.mine;
  const twinSideOwner =
    thisProject.id === twin.mine.id ? twin.theirOwner : { login: twin.mine.ownerLogin, avatarUrl: null as string | null };

  const leftLabel = ownerView ? "Yours" : "This project";
  const rightLabel = ownerView ? "Theirs" : "Twin";
  const leftProject = ownerView ? twin.mine : thisProject;
  const rightProject = ownerView ? twin.theirs : twinProject;
  const rightTitle = ownerView ? (
    <>
      <span className="font-bold break-all">
        {twin.theirOwner.login}/{twin.theirs.title}
      </span>
    </>
  ) : (
    <span className="font-bold break-all">
      {twinSideOwner.login}/{twinProject.title}
    </span>
  );
  const revivingProject = ownerView ? twin.theirs : twinProject;
  const footerOwner = ownerView
    ? twin.theirOwner
    : twinProject.id === twin.theirs.id
      ? twin.theirOwner
      : { login: twin.mine.ownerLogin, avatarUrl: null as string | null };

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
            plan: "free",
          },
          toUser: twin.theirOwner,
          fromProject: twin.mine,
          toProject: twin.theirs,
          prompt: twin.whyTalk ?? "Compare where you both stalled and what still works.",
          messages: [],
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
        onMeetError?.("Chat is rolling out — try again in a moment.");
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
      <h3 className="sk-prose break-words font-semibold">{twin.label}</h3>
      {twin.whyTalk ? <p className="sk-prose-muted mt-2">{twin.whyTalk}</p> : null}

      <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div className="border border-line bg-bg p-3">
          <p className="text-xs font-medium text-muted">{leftLabel}</p>
          <p className="mt-1.5 break-words text-sm text-fg">
            <span className="font-bold">{leftProject.title}</span>
            {leftProject.purpose ? <span className="text-muted"> — {leftProject.purpose}</span> : null}
          </p>
          {leftProject.stage ? (
            <div className="mt-2">
              <Pill variant={leftProject.stage}>
                {ownerView ? `yours · ${leftProject.stage}` : leftProject.stage}
              </Pill>
            </div>
          ) : null}
        </div>
        <div className="border border-line bg-bg p-3">
          <p className="text-xs font-medium text-muted">{rightLabel}</p>
          <p className="mt-1.5 break-words text-sm text-fg">
            {rightTitle}
            {rightProject.purpose ? <span className="text-muted"> — {rightProject.purpose}</span> : null}
          </p>
          {rightProject.stage ? (
            <div className="mt-2">
              <Pill variant={rightProject.stage}>
                {ownerView ? `theirs · ${rightProject.stage}` : rightProject.stage}
              </Pill>
            </div>
          ) : null}
        </div>
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-2">
        {revivingProject.isSeed ? <Pill variant="seed">seed</Pill> : null}
        {revivingProject.activeStake?.status === "active" && revivingProject.activeStake ? (
          <>
            <Pill variant="reviving">reviving</Pill>
            <Countdown deadlineAt={revivingProject.activeStake.deadlineAt} />
          </>
        ) : null}
      </div>

      {ownerView ? (
        <div ref={meetBtnRef} className="mt-4 flex w-full flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center">
          {outgoingPending ? (
            <p className="text-sm text-muted">Request sent — waiting for @{twin.theirOwner.login}</p>
          ) : incomingPending ? (
            <p className="sk-body text-muted">They wrote you — check the panel above.</p>
          ) : hasActiveMeet ? null : canMessage ? (
            <button
              type="button"
              className="join-link w-full justify-center disabled:cursor-not-allowed disabled:opacity-45 sm:w-auto"
              disabled={busy || !inRoom}
              title={!inRoom ? "Not in the room yet" : undefined}
              onClick={() => void requestMeet()}
            >
              {busy ? "Sending…" : "Message them →"}
            </button>
          ) : (
            <Link href="/plans" className="join-link w-full justify-center sm:w-auto">
              Pro to message →
            </Link>
          )}
          {!inRoom && !outgoingPending ? (
            <p className="text-xs text-muted">Not in the room yet</p>
          ) : null}
          <Link href={stakeHref} className="join-link-alt w-full justify-center sm:w-auto">
            Revive your half →
          </Link>
        </div>
      ) : null}

      <div className="mt-4 flex flex-wrap items-center gap-x-3 gap-y-2 border-t border-dashed border-line pt-4">
        <Avatar src={footerOwner.avatarUrl} login={footerOwner.login} size="sm" />
        <Link
          href={`https://github.com/${footerOwner.login}`}
          className="sk-link text-sm"
          target="_blank"
          rel="noreferrer"
        >
          @{footerOwner.login}
        </Link>
        {(ownerView ? twin.theirs.url : twinProject.url) ? (
          <Link
            href={(ownerView ? twin.theirs.url : twinProject.url) ?? "#"}
            className="sk-link text-sm"
            target="_blank"
            rel="noreferrer"
          >
            repo →
          </Link>
        ) : null}
      </div>
    </SkCard>
  );
}