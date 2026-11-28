import type { Meetup } from "@halfbuilt/shared";
import { api, ApiRequestError } from "@/lib/api";
import { MOCK_MEETUPS } from "@/components/me/mock";

type MeetupsPollOptions = {
  mock?: boolean;
};

let meetups: Meetup[] = [];
let pollMock = false;
let pollRefs = 0;
let pollTimer: number | null = null;
let listeners = new Set<() => void>();

function emit() {
  for (const listener of listeners) {
    listener();
  }
}

export function subscribeMeetups(onStoreChange: () => void): () => void {
  listeners.add(onStoreChange);
  return () => listeners.delete(onStoreChange);
}

export function getMeetupsSnapshot(): Meetup[] {
  return meetups;
}

export function meetupAttentionCount(list: Meetup[]): number {
  return list.filter(
    (m) =>
      m.status !== "declined" &&
      ((m.direction === "incoming" && m.status === "requested") || m.status === "accepted"),
  ).length;
}

export function upsertMeetupInStore(next: Meetup) {
  const rest = meetups.filter((m) => m.id !== next.id);
  meetups = [next, ...rest];
  emit();
}

export function removeMeetupFromStore(id: string) {
  meetups = meetups.filter((m) => m.id !== id);
  emit();
}

export function setMeetupsInStore(next: Meetup[]) {
  meetups = next;
  emit();
}

export async function refetchMeetups(): Promise<void> {
  if (pollMock) {
    meetups = MOCK_MEETUPS;
    emit();
    return;
  }
  try {
    const res = await api.meetups();
    meetups = res.meetups;
    emit();
  } catch (err) {
    if (err instanceof ApiRequestError && (err.status === 501 || err.code === "UNAUTHENTICATED")) {
      return;
    }
  }
}

function stopPollTimer() {
  if (pollTimer != null) {
    window.clearInterval(pollTimer);
    pollTimer = null;
  }
}

function startPollTimer() {
  if (pollTimer != null || pollRefs === 0) return;
  const tick = () => {
    if (document.hidden) return;
    void refetchMeetups();
  };
  void refetchMeetups();
  pollTimer = window.setInterval(tick, 5000);
}

function onVisChange() {
  if (!document.hidden && pollRefs > 0) void refetchMeetups();
}

if (typeof document !== "undefined") {
  document.addEventListener("visibilitychange", onVisChange);
  window.addEventListener("focus", onVisChange);
}

export function acquireMeetupsPoll(options: MeetupsPollOptions = {}): () => void {
  pollRefs += 1;
  if (options.mock !== undefined) pollMock = options.mock;
  if (pollMock && meetups.length === 0) {
    meetups = MOCK_MEETUPS;
    emit();
  }
  startPollTimer();
  return () => {
    pollRefs = Math.max(0, pollRefs - 1);
    if (pollRefs === 0) stopPollTimer();
  };
}