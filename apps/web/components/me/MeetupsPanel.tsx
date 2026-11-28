"use client";

import type { Meetup, UserPublic } from "@halfbuilt/shared";
import { planCovers } from "@halfbuilt/shared";
import Link from "next/link";
import { Avatar } from "@/components/ui/Avatar";
import { partnerUser } from "@/components/me/meetupUtils";
import { ShortChat } from "@/components/me/ShortChat";

type MeetupsPanelProps = {
  meetups: Meetup[];
  viewer: UserPublic;
  busyId: string | null;
  onAccept: (id: string) => void;
  onDecline: (id: string) => void;
  onMet: (id: string) => void;
  onBuilding: (id: string) => void;
  mock?: boolean;
};

export function MeetupsPanel({
  meetups,
  viewer,
  busyId,
  onAccept,
  onDecline,
  onMet,
  onBuilding,
  mock = false,
}: MeetupsPanelProps) {
  const visible = meetups.filter((m) => m.status !== "declined");
  if (visible.length === 0) return null;

  const incomingRequests = visible.filter((m) => m.direction === "incoming" && m.status === "requested");
  const active = visible.filter((m) => m.status === "accepted" || m.status === "met" || m.status === "building");
  const outgoingWait = visible.filter((m) => m.direction === "outgoing" && m.status === "requested");

  return (
    <section className="mb-10 flex flex-col gap-4">
      {incomingRequests.map((m) => (
        <IncomingRequestCard
          key={m.id}
          meetup={m}
          busy={busyId === m.id}
          onAccept={() => onAccept(m.id)}
          onDecline={() => onDecline(m.id)}
          viewerId={viewer.id}
          mock={mock}
          canMessage={mock || planCovers(viewer.plan, "pro")}
        />
      ))}

      {active.map((m) => (
        <ActiveMeetCard
          key={m.id}
          meetup={m}
          viewerId={viewer.id}
          busy={busyId === m.id}
          onMet={() => onMet(m.id)}
          onBuilding={() => onBuilding(m.id)}
          mock={mock}
        />
      ))}

      {outgoingWait.map((m) => {
        const partner = partnerUser(m, viewer.id);
        return (
          <article key={m.id} className="sk-terminal w-full">
            <div className="panel-inner">
              <p className="meet-wait">waiting for @{partner.login}…</p>
              <ShortChat meetup={m} viewerId={viewer.id} mock={mock} />
            </div>
          </article>
        );
      })}
    </section>
  );
}

function IncomingRequestCard({
  meetup,
  busy,
  onAccept,
  onDecline,
  viewerId,
  mock,
  canMessage,
}: {
  meetup: Meetup;
  busy: boolean;
  onAccept: () => void;
  onDecline: () => void;
  viewerId: string;
  mock: boolean;
  canMessage: boolean;
}) {
  return (
    <article className="sk-terminal w-full">
      <div className="panel-head">
        <span className="panel-head-title">
          <span className="panel-head-dot" aria-hidden />
          meet.request
        </span>
        <span className="panel-head-tag">INCOMING</span>
      </div>
      <div className="panel-inner">
        <p className="sk-body text-muted">
          @{meetup.fromUser.login} wants to talk about{" "}
          <span className="text-fg">{meetup.fromProject.title}</span> ×{" "}
          <span className="text-fg">{meetup.toProject.title}</span>
        </p>
        {meetup.prompt ? <p className="meet-now-prompt mt-3">{meetup.prompt}</p> : null}
        <ShortChat meetup={meetup} viewerId={viewerId} mock={mock} />
        <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:flex-wrap">
          {canMessage ? (
            <sakuga-button type="button" disabled={busy} onClick={() => onAccept()}>
              Accept
            </sakuga-button>
          ) : (
            <Link href="/plans" className="join-link">
              Pro to reply →
            </Link>
          )}
          <sakuga-button type="button" variant="secondary" disabled={busy} onClick={() => onDecline()}>
            Not now
          </sakuga-button>
        </div>
      </div>
    </article>
  );
}

function ActiveMeetCard({
  meetup,
  viewerId,
  busy,
  onMet,
  onBuilding,
  mock,
}: {
  meetup: Meetup;
  viewerId: string;
  busy: boolean;
  onMet: () => void;
  onBuilding: () => void;
  mock: boolean;
}) {
  const partner = partnerUser(meetup, viewerId);
  const self = meetup.fromUser.id === viewerId ? meetup.fromUser : meetup.toUser;

  if (meetup.status === "building") {
    return (
      <article className="sk-terminal w-full">
        <div className="panel-head">
          <span className="panel-head-title">
            <span className="panel-head-dot" aria-hidden />
            meet.building
          </span>
          <span className="panel-head-tag">CHAT</span>
        </div>
        <div className="panel-inner text-center">
          <h2 className="meet-now-headline">
            Building <span className="sk-lime">together.</span>
          </h2>
          <p className="meet-now-prompt mt-4">{meetup.prompt}</p>
          <div className="mt-5 flex items-center justify-center gap-4">
            <Avatar src={self.avatarUrl} login={self.login} size="lg" />
            <span className="text-2xl text-muted">↔</span>
            <Avatar src={partner.avatarUrl} login={partner.login} size="lg" />
          </div>
          <ShortChat meetup={meetup} viewerId={viewerId} mock={mock} />
        </div>
      </article>
    );
  }

  return (
    <article className="sk-terminal w-full">
      <div className="panel-head">
        <span className="panel-head-title">
          <span className="panel-head-dot" aria-hidden />
          meet.now
        </span>
          <span className="panel-head-tag">CHAT</span>
        </div>
        <div className="panel-inner text-center">
          <h2 className="meet-now-headline">
            Chat with <span className="sk-lime">@{partner.login}</span>
          </h2>
        <p className="meet-now-prompt mt-4">{meetup.prompt}</p>
        <div className="mt-5 flex items-center justify-center gap-4">
          <Avatar src={self.avatarUrl} login={self.login} size="lg" />
          <span className="text-2xl text-muted">↔</span>
          <Avatar src={partner.avatarUrl} login={partner.login} size="lg" />
        </div>
        {meetup.status === "accepted" ? (
          <div className="mt-6">
            <button type="button" disabled={busy} onClick={() => onMet()} className="join-link-alt w-full sm:w-auto">
              We met ✓
            </button>
          </div>
        ) : null}
        {meetup.status === "met" ? (
          <div className="mt-6">
            <sakuga-button type="button" disabled={busy} onClick={() => onBuilding()}>
              We&apos;re building something together
            </sakuga-button>
          </div>
        ) : null}
        <ShortChat meetup={meetup} viewerId={viewerId} mock={mock} />
      </div>
    </article>
  );
}