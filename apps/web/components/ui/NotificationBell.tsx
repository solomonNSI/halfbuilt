"use client";

import type { Meetup, UserPublic } from "@halfbuilt/shared";
import { planCovers } from "@halfbuilt/shared";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { api, ApiRequestError } from "@/lib/api";
import { partnerUser } from "@/components/me/meetupUtils";
import { ShortChat } from "@/components/me/ShortChat";
import { fxBurstAt, fxSfxAt } from "@/components/sakuga/fx";
import {
  acquireMeetupsPoll,
  getMeetupsSnapshot,
  meetupAttentionCount,
  refetchMeetups,
  removeMeetupFromStore,
  subscribeMeetups,
  upsertMeetupInStore,
} from "@/components/ui/meetupsStore";

const BASE_TITLE = "Halfbuilt";

function BellIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden className="notif-bell-icon">
      <path
        d="M12 3a4.5 4.5 0 0 0-4.5 4.5v1.6c0 .5-.2 1-.5 1.4L5.8 13.2A1.2 1.2 0 0 0 7 15h10a1.2 1.2 0 0 0 1.2-1.8l-1.2-2.7a2 2 0 0 1-.5-1.4V7.5A4.5 4.5 0 0 0 12 3Z"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinejoin="round"
      />
      <path d="M10 17a2 2 0 0 0 4 0" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
    </svg>
  );
}

type NotificationBellProps = {
  user: UserPublic;
};

export function NotificationBell({ user }: NotificationBellProps) {
  const searchParams = useSearchParams();
  const mockMode = searchParams.get("mock") === "1";
  const meetups = useSyncExternalStore(subscribeMeetups, getMeetupsSnapshot, () => []);
  const [open, setOpen] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);

  useEffect(() => acquireMeetupsPoll({ mock: mockMode }), [mockMode]);

  const attention = meetupAttentionCount(meetups);

  useEffect(() => {
    document.title = attention > 0 ? `(${attention}) ${BASE_TITLE}` : BASE_TITLE;
    return () => {
      document.title = BASE_TITLE;
    };
  }, [attention]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    const onPointer = (e: MouseEvent) => {
      const el = rootRef.current;
      if (el && !el.contains(e.target as Node)) setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener("mousedown", onPointer);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("mousedown", onPointer);
    };
  }, [open]);

  const visible = meetups.filter((m) => m.status !== "declined");
  const incoming = visible.filter((m) => m.direction === "incoming" && m.status === "requested");
  const accepted = visible.filter((m) => m.status === "accepted");
  const outgoingWait = visible.filter((m) => m.direction === "outgoing" && m.status === "requested");

  const respond = useCallback(
    async (id: string, action: "accept" | "decline") => {
      setBusyId(id);
      try {
        if (mockMode) {
          if (action === "decline") {
            removeMeetupFromStore(id);
          } else {
            const current = meetups.find((m) => m.id === id);
            if (current) {
              upsertMeetupInStore({
                ...current,
                status: "accepted",
                acceptedAt: new Date().toISOString(),
              });
            }
            if (panelRef.current) {
              fxSfxAt(panelRef.current, "don");
              fxBurstAt(panelRef.current, { r: 40 });
            }
          }
          return;
        }
        const res = await api.respondMeetup(id, { action });
        if (action === "decline") {
          removeMeetupFromStore(res.meetup.id);
        } else {
          upsertMeetupInStore(res.meetup);
          if (panelRef.current) {
            fxSfxAt(panelRef.current, "don");
            fxBurstAt(panelRef.current, { r: 40 });
          }
        }
      } catch (err) {
        if (!(err instanceof ApiRequestError)) return;
      } finally {
        setBusyId(null);
        void refetchMeetups();
      }
    },
    [mockMode, meetups],
  );

  const meMeetupsHref = mockMode ? "/me?mock=1#meetups" : "/me#meetups";

  return (
    <div className="notif-root" ref={rootRef}>
      <button
        type="button"
        className="notif-bell-btn"
        aria-label={attention > 0 ? `${attention} meetup notifications` : "Meetup notifications"}
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
      >
        <BellIcon />
        {attention > 0 ? (
          <span className="notif-badge" aria-hidden>
            {attention > 9 ? "9+" : attention}
          </span>
        ) : null}
      </button>

      {open ? (
        <div className="notif-panel sk-terminal" ref={panelRef} role="dialog" aria-label="Meetup notifications">
          <div className="panel-head">
            <span className="panel-head-title">
              <span className="panel-head-dot" aria-hidden />
              notifications
            </span>
            <span className="panel-head-tag">MEETUPS</span>
          </div>
          <div className="notif-panel-body panel-inner">
            {incoming.length === 0 && accepted.length === 0 && outgoingWait.length === 0 ? (
              <p className="text-sm text-muted">No chats yet — tap Message them on a twin.</p>
            ) : null}

            {incoming.map((m) => (
              <IncomingNotif
                key={m.id}
                meetup={m}
                viewerId={user.id}
                mock={mockMode}
                busy={busyId === m.id}
                onAccept={() => void respond(m.id, "accept")}
                onDecline={() => void respond(m.id, "decline")}
                canMessage={mockMode || planCovers(user.plan, "pro")}
              />
            ))}

            {accepted.map((m) => (
              <div key={m.id} className="notif-item">
                <Link href={meMeetupsHref} className="sk-link text-sm" onClick={() => setOpen(false)}>
                  Chat with @{partnerUser(m, user.id).login}
                </Link>
                {m.prompt ? (
                  <p className="notif-prompt">{m.prompt}</p>
                ) : null}
                <ShortChat meetup={m} viewerId={user.id} mock={mockMode} />
              </div>
            ))}

            {outgoingWait.map((m) => (
              <div key={m.id} className="notif-item">
                <p className="notif-wait text-sm text-muted">waiting for @{partnerUser(m, user.id).login}…</p>
                <ShortChat meetup={m} viewerId={user.id} mock={mockMode} />
              </div>
            ))}
          </div>
        </div>
      ) : null}
    </div>
  );
}

function IncomingNotif({
  meetup,
  viewerId,
  mock,
  busy,
  onAccept,
  onDecline,
  canMessage,
}: {
  meetup: Meetup;
  viewerId: string;
  mock: boolean;
  busy: boolean;
  onAccept: () => void;
  onDecline: () => void;
  canMessage: boolean;
}) {
  const theirProject = meetup.fromProject;
  const yourProject = meetup.toProject;
  const fromLogin = meetup.fromUser.login;

  return (
    <article className="notif-item">
      <p className="text-sm text-fg">
        @{fromLogin} wants to talk
      </p>
      <p className="text-sm text-muted">
        {theirProject.title} × {yourProject.title}
      </p>
      {meetup.prompt ? <p className="notif-prompt">{meetup.prompt}</p> : null}
      <ShortChat meetup={meetup} viewerId={viewerId} mock={mock} />
      <div className="notif-actions">
        {canMessage ? (
          <button type="button" className="join-link text-xs" disabled={busy} onClick={onAccept}>
            {busy ? "…" : "Accept"}
          </button>
        ) : (
          <Link href="/plans" className="join-link text-xs">
            Pro to reply →
          </Link>
        )}
        <button type="button" className="join-link-alt text-xs" disabled={busy} onClick={onDecline}>
          Not now
        </button>
      </div>
    </article>
  );
}