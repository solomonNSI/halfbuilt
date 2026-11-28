"use client";

import type { Plan, Venue, VenuePresence } from "@halfbuilt/shared";
import { planCovers } from "@halfbuilt/shared";
import Link from "next/link";
import { useState } from "react";
import { api } from "@/lib/api";

export function ProfilePlaces({
  plan,
  venues,
  chatgptUrl,
  mock = false,
  onVenues,
  onChatgpt,
}: {
  plan: Plan;
  venues: Venue[];
  chatgptUrl: string | null;
  mock?: boolean;
  onVenues: (venues: Venue[]) => void;
  onChatgpt: (url: string | null) => void;
}) {
  const [name, setName] = useState("");
  const [chat, setChat] = useState(chatgptUrl ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const elite = planCovers(plan, "elite");

  async function add(presence: VenuePresence) {
    const trimmed = name.trim();
    if (!trimmed || busy) return;
    setBusy(true);
    setError(null);
    try {
      if (mock) {
        const rest = presence === "here" ? venues.map((venue) => (venue.presence === "here" ? { ...venue, presence: "been" as const } : venue)) : venues;
        onVenues([{ id: `mock-venue-${Date.now()}`, name: trimmed, presence, createdAt: new Date().toISOString() }, ...rest]);
        setName("");
        return;
      }
      const res = await api.addVenue({ name: trimmed, presence });
      onVenues(res.venues);
      setName("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not add that place");
    } finally {
      setBusy(false);
    }
  }

  async function remove(id: string) {
    setError(null);
    try {
      if (mock) {
        onVenues(venues.filter((venue) => venue.id !== id));
        return;
      }
      const res = await api.removeVenue(id);
      onVenues(res.venues);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not remove that place");
    }
  }

  async function connect() {
    const url = chat.trim();
    if (!elite || busy) return;
    setBusy(true);
    setError(null);
    try {
      if (mock) {
        onChatgpt(url || null);
        return;
      }
      const res = await api.connectChatgpt({ url: url ? url : null });
      onChatgpt(res.chatgptUrl);
      setChat(res.chatgptUrl ?? "");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not connect ChatGPT");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mt-6 grid gap-4 md:grid-cols-2">
      <section className="border border-line bg-panel px-4 py-3">
        <p className="font-mono text-xs uppercase tracking-[0.14em] text-muted">Where</p>
        <form
          className="mt-3 flex flex-col gap-2 sm:flex-row"
          onSubmit={(event) => {
            event.preventDefault();
            void add("here");
          }}
        >
          <input
            value={name}
            onChange={(event) => setName(event.target.value)}
            maxLength={80}
            placeholder="today's hackathon"
            aria-label="Venue"
            className="min-w-0 flex-1 border border-line bg-bg px-2 py-1.5 font-mono text-sm text-fg outline-none placeholder:text-muted"
          />
          <button type="submit" disabled={busy || name.trim().length === 0} className="join-link text-xs">
            I'm here
          </button>
          <button
            type="button"
            disabled={busy || name.trim().length === 0}
            className="join-link-alt text-xs"
            onClick={() => void add("been")}
          >
            I was there
          </button>
        </form>
        {venues.length === 0 ? <p className="mt-3 text-sm text-muted">Add where you are, or where you were.</p> : null}
        <ul className="mt-3 flex flex-wrap gap-2">
          {venues.map((venue) => (
            <li key={venue.id} className="flex items-center gap-2 border border-line px-2 py-1 font-mono text-xs text-fg">
              <span className="text-muted">{venue.presence === "here" ? "here" : "been"}</span>
              {venue.name}
              <button type="button" className="text-muted" aria-label={`Remove ${venue.name}`} onClick={() => void remove(venue.id)}>
                ×
              </button>
            </li>
          ))}
        </ul>
      </section>

      <section className="border border-line bg-panel px-4 py-3">
        <p className="font-mono text-xs uppercase tracking-[0.14em] text-muted">Beyond GitHub</p>
        {elite ? (
          <form
            className="mt-3 flex flex-col gap-2 sm:flex-row"
            onSubmit={(event) => {
              event.preventDefault();
              void connect();
            }}
          >
            <input
              value={chat}
              onChange={(event) => setChat(event.target.value)}
              placeholder="https://chatgpt.com/share/…"
              aria-label="ChatGPT share link"
              className="min-w-0 flex-1 border border-line bg-bg px-2 py-1.5 font-mono text-sm text-fg outline-none placeholder:text-muted"
            />
            <button type="submit" disabled={busy} className="join-link text-xs">
              {chatgptUrl ? "Update" : "Connect ChatGPT"}
            </button>
          </form>
        ) : (
          <p className="mt-3 text-sm text-muted">
            Elite connects a ChatGPT chat, so a halfbuilt can exist before it is a repo.{" "}
            <Link href="/plans" className="sk-link">
              See Elite →
            </Link>
          </p>
        )}
        {chatgptUrl ? (
          <a href={chatgptUrl} className="sk-link mt-3 block truncate text-sm" target="_blank" rel="noreferrer">
            {chatgptUrl}
          </a>
        ) : null}
      </section>
      {error ? <p className="text-xs text-muted md:col-span-2">{error}</p> : null}
    </div>
  );
}
