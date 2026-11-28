"use client";

import type { Meetup } from "@halfbuilt/shared";
import { MEETUP_MESSAGE_MAX_CHARS, chatMessageLimit, planCovers } from "@halfbuilt/shared";
import Link from "next/link";
import { useState, type FormEvent } from "react";
import { api } from "@/lib/api";
import { upsertMeetupInStore } from "@/components/ui/meetupsStore";

export function ShortChat({
  meetup,
  viewerId,
  mock = false,
}: {
  meetup: Meetup;
  viewerId: string;
  mock?: boolean;
}) {
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const viewer = meetup.fromUser.id === viewerId ? meetup.fromUser : meetup.toUser;
  const canWrite = mock || planCovers(viewer.plan, "pro");
  const cap = chatMessageLimit(meetup.fromUser.plan, meetup.toUser.plan);
  const full = meetup.messages.length >= cap;

  async function send(event: FormEvent) {
    event.preventDefault();
    const body = draft.trim();
    if (!body || full || busy) return;
    setBusy(true);
    setError(null);
    try {
      if (mock) {
        upsertMeetupInStore({
          ...meetup,
          messages: [
            ...meetup.messages,
            {
              id: `mock-msg-${Date.now()}`,
              userId: viewerId,
              login: "you",
              body,
              createdAt: new Date().toISOString(),
            },
          ],
        });
        setDraft("");
        return;
      }
      const res = await api.sendMeetupMessage(meetup.id, { body });
      upsertMeetupInStore(res.meetup);
      setDraft("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not send");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mt-4 space-y-2 text-left">
      <p className="font-mono text-xs uppercase tracking-[0.14em] text-muted">Short chat</p>
      {meetup.messages.length === 0 ? (
        <p className="text-sm text-muted">A few lines. You can find each other in the building.</p>
      ) : (
        <ul className="max-h-36 space-y-1 overflow-y-auto">
          {meetup.messages.map((message) => (
            <li key={message.id} className="text-sm leading-snug text-fg">
              <span className="text-muted">@{message.userId === viewerId ? "you" : message.login}</span> {message.body}
            </li>
          ))}
        </ul>
      )}
      {!canWrite ? (
        <Link href="/plans" className="sk-link text-sm">
          Pro to reply →
        </Link>
      ) : full ? (
        <p className="text-xs text-muted">That&apos;s the whole chat.</p>
      ) : (
        <form className="flex gap-2" onSubmit={(event) => void send(event)}>
          <input
            value={draft}
            maxLength={MEETUP_MESSAGE_MAX_CHARS}
            onChange={(event) => setDraft(event.target.value)}
            placeholder="A short line"
            aria-label="Short message"
            className="min-w-0 flex-1 border border-line bg-bg px-2 py-1.5 font-mono text-sm text-fg outline-none placeholder:text-muted"
          />
          <button type="submit" disabled={busy || draft.trim().length === 0} className="join-link text-xs disabled:opacity-45">
            {busy ? "…" : "Send"}
          </button>
        </form>
      )}
      {error ? <p className="text-xs text-muted">{error}</p> : null}
    </div>
  );
}
