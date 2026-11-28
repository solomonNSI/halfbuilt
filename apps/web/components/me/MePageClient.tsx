"use client";

import type { Meetup, MeResponse } from "@halfbuilt/shared";
import { planCovers } from "@halfbuilt/shared";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { api, ApiRequestError } from "@/lib/api";
import { Avatar } from "@/components/ui/Avatar";
import { Pill } from "@/components/ui/Pill";
import { ProjectCard } from "@/components/me/ProjectCard";
import { TwinRow } from "@/components/me/TwinRow";
import { UnpushedForm } from "@/components/me/UnpushedForm";
import { MeetupsPanel } from "@/components/me/MeetupsPanel";
import { meetupForTwin } from "@/components/me/meetupUtils";
import { MOCK_ME } from "@/components/me/mock";
import {
  acquireMeetupsPoll,
  getMeetupsSnapshot,
  refetchMeetups,
  removeMeetupFromStore,
  subscribeMeetups,
  upsertMeetupInStore,
} from "@/components/ui/meetupsStore";
import { SakugaScripts } from "@/components/sakuga/SakugaScripts";
import { SakugaToastHost, type SakugaToastHostHandle } from "@/components/sakuga/SakugaToastHost";
import { Kicker } from "@/components/ui/Kicker";
import { TopNav } from "@/components/ui/TopNav";
import { MeWhatNowStrip } from "@/components/me/MeWhatNowStrip";
import { MeSectionNav, type MeSectionId } from "@/components/me/MeSectionNav";
import { ProfilePlaces } from "@/components/me/ProfilePlaces";
import { fxBurstAt, fxSfxAt } from "@/components/sakuga/fx";

function shouldPoll(data: MeResponse): boolean {
  const scanRunning = data.scan?.status === "queued" || data.scan?.status === "running";
  const stakePending = data.stakes.some((s) => s.status === "pending");
  return scanRunning || stakePending;
}

function twinMatchesQuery(twin: MeResponse["twins"][number], q: string): boolean {
  const haystack = [
    twin.label,
    twin.whyTalk ?? "",
    twin.mine.purpose ?? "",
    twin.mine.title,
    twin.theirs.purpose ?? "",
    twin.theirs.title,
    twin.theirOwner.login,
    ...twin.mine.tags,
    ...twin.theirs.tags,
  ]
    .join(" ")
    .toLowerCase();
  return haystack.includes(q);
}

function stakesRevived(data: MeResponse): boolean {
  const fromStakes = data.stakes.some((s) => s.status === "active" || s.status === "shipped" || s.status === "refunded");
  const fromProjects = data.projects.some(
    (p) => p.activeStake?.status === "active" || p.activeStake?.status === "shipped",
  );
  return fromStakes || fromProjects;
}

function activeStakeTarget(data: MeResponse): { id: string; deadlineAt: string } | null {
  const active = data.stakes.find((s) => s.status === "active");
  if (active) return { id: active.id, deadlineAt: active.deadlineAt };
  const projectStake = data.projects.find((p) => p.activeStake?.status === "active")?.activeStake;
  if (projectStake) return { id: projectStake.id, deadlineAt: projectStake.deadlineAt };
  return null;
}

export function MePageClient() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const mockMode = searchParams.get("mock") === "1";
  const verifyFailed = searchParams.get("verify") === "failed";
  const stakeTarget = searchParams.get("stake");
  const donLanding = searchParams.get("don") === "1";

  const [data, setData] = useState<MeResponse | null>(mockMode ? MOCK_ME : null);
  const [stakeHighlight, setStakeHighlight] = useState<string | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [twinQuery, setTwinQuery] = useState("");
  const [toggleBusyId, setToggleBusyId] = useState<string | null>(null);
  const [skippedOpen, setSkippedOpen] = useState(false);
  const meetups = useSyncExternalStore(subscribeMeetups, getMeetupsSnapshot, () => []);
  const [meetBusyId, setMeetBusyId] = useState<string | null>(null);
  const [twinsExpanded, setTwinsExpanded] = useState(false);
  const [moreReposOpen, setMoreReposOpen] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [rescanBusy, setRescanBusy] = useState(false);
  const [lastUpdated, setLastUpdated] = useState<number | null>(null);
  const [activeSection, setActiveSection] = useState<MeSectionId>("me-twins");
  const [tick, setTick] = useState(0);
  const toastRef = useRef<SakugaToastHostHandle>(null);
  const twinSectionRef = useRef<HTMLElement>(null);
  const meetupsSectionRef = useRef<HTMLElement>(null);
  const projectsSectionRef = useRef<HTMLElement>(null);
  const ponPlayed = useRef(false);
  const donPlayed = useRef(false);

  const showToast = useCallback((message: string) => {
    toastRef.current?.show?.(message);
  }, []);

  const refresh = useCallback(async () => {
    if (mockMode) {
      setData(MOCK_ME);
      setLastUpdated(Date.now());
      return;
    }
    try {
      const me = await api.me();
      setData(me);
      setLoadError(null);
      setLastUpdated(Date.now());
    } catch (err) {
      if (err instanceof ApiRequestError && err.code === "UNAUTHENTICATED") {
        window.location.href = "/";
        return;
      }
      setLoadError(err instanceof Error ? err.message : "Could not load profile");
    }
  }, [mockMode]);

  const refreshMeetups = useCallback(async () => {
    await refetchMeetups();
    setLastUpdated(Date.now());
  }, []);

  useEffect(() => acquireMeetupsPoll({ mock: mockMode }), [mockMode]);

  useEffect(() => {
    void refresh();
    void refreshMeetups();
  }, [refresh, refreshMeetups]);

  useEffect(() => {
    if (!data) return;
    if (window.location.hash !== "#meetups") return;
    const t = window.setTimeout(() => {
      meetupsSectionRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    }, 80);
    return () => window.clearTimeout(t);
  }, [data]);

  useEffect(() => {
    if (mockMode || !data || !shouldPoll(data)) return;
    const id = window.setInterval(() => void refresh(), 5000);
    return () => window.clearInterval(id);
  }, [mockMode, data, refresh]);

  useEffect(() => {
    if (!stakeTarget || !data) return;
    const el = document.getElementById(`project-${stakeTarget}`);
    if (!el) return;
    const scrollTimer = window.setTimeout(() => {
      el.scrollIntoView({ behavior: "smooth", block: "center" });
      setStakeHighlight(stakeTarget);
      window.setTimeout(() => setStakeHighlight(null), 2000);
    }, 120);
    return () => window.clearTimeout(scrollTimer);
  }, [stakeTarget, data]);

  useEffect(() => {
    if (!donLanding || donPlayed.current) return;
    donPlayed.current = true;
    const main = document.querySelector("main");
    if (!main) return;
    const t = window.setTimeout(() => {
      fxSfxAt(main as HTMLElement, "don");
      fxBurstAt(main as HTMLElement, { r: 48 });
    }, 200);
    return () => window.clearTimeout(t);
  }, [donLanding]);

  useEffect(() => {
    if (!data?.twins.length || ponPlayed.current || !twinSectionRef.current) return;
    ponPlayed.current = true;
    const t = window.setTimeout(() => {
      fxSfxAt(twinSectionRef.current!, "pon");
    }, 400);
    return () => window.clearTimeout(t);
  }, [data?.twins.length]);

  const filteredTwins = useMemo(() => {
    if (!data) return [];
    const q = twinQuery.trim().toLowerCase();
    if (!q) return data.twins;
    return data.twins.filter((t) => twinMatchesQuery(t, q));
  }, [data, twinQuery]);

  const reviewed = data?.projects.filter((p) => p.scanStatus === "reviewed") ?? [];
  const skipped = data?.projects.filter((p) => p.scanStatus === "skipped") ?? [];
  const visibleMeetups = useMemo(() => meetups.filter((m) => m.status !== "declined"), [meetups]);

  const selectedReviewed = useMemo(() => reviewed.filter((p) => p.selected), [reviewed]);
  const moreReviewed = useMemo(() => reviewed.filter((p) => !p.selected), [reviewed]);

  const twinsToShow = useMemo(() => {
    if (twinsExpanded || twinQuery.trim()) return filteredTwins;
    return filteredTwins.slice(0, 5);
  }, [filteredTwins, twinsExpanded, twinQuery]);

  const meetDone = useMemo(
    () => visibleMeetups.some((m) => m.status === "accepted" || m.status === "met" || m.status === "building"),
    [visibleMeetups],
  );

  const stakeDone = data ? stakesRevived(data) : false;
  const activeStake = data ? activeStakeTarget(data) : null;

  const sectionTabs = useMemo(() => {
    const tabs: { id: MeSectionId; label: string; count: number }[] = [
      { id: "me-twins", label: "Twins", count: data?.twins.length ?? 0 },
    ];
    if (visibleMeetups.length > 0) {
      tabs.splice(0, 0, { id: "meetups", label: "Meetups", count: visibleMeetups.length });
    }
    tabs.push({ id: "me-projects", label: "Projects", count: reviewed.length });
    return tabs;
  }, [data?.twins.length, visibleMeetups.length, reviewed.length]);

  useEffect(() => {
    if (!lastUpdated) return;
    const id = window.setInterval(() => setTick((t) => t + 1), 1000);
    return () => window.clearInterval(id);
  }, [lastUpdated]);

  useEffect(() => {
    if (!data) return;
    const sections = (
      [
        { id: "meetups" as const, el: meetupsSectionRef.current },
        { id: "me-twins" as const, el: twinSectionRef.current },
        { id: "me-projects" as const, el: projectsSectionRef.current },
      ] satisfies { id: MeSectionId; el: HTMLElement | null }[]
    ).filter((s): s is { id: MeSectionId; el: HTMLElement } => !!s.el);

    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((e) => e.isIntersecting)
          .sort((a, b) => b.intersectionRatio - a.intersectionRatio);
        const top = visible[0]?.target.id as MeSectionId | undefined;
        if (top) setActiveSection(top);
      },
      { rootMargin: "-120px 0px -55% 0px", threshold: [0.12, 0.35, 0.6] },
    );

    for (const s of sections) {
      if (s.el) observer.observe(s.el);
    }
    return () => observer.disconnect();
  }, [data, visibleMeetups.length]);

  async function manualRefresh() {
    setRefreshing(true);
    try {
      await Promise.all([refresh(), refreshMeetups()]);
    } finally {
      setRefreshing(false);
    }
  }

  async function handleRescan() {
    if (mockMode) {
      router.push("/join");
      return;
    }
    setRescanBusy(true);
    try {
      await api.rescan();
      router.push("/join");
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Rescan failed");
    } finally {
      setRescanBusy(false);
    }
  }

  const updatedAgo =
    lastUpdated != null ? Math.max(0, Math.floor((Date.now() - lastUpdated) / 1000)) : null;
  void tick;

  async function handleToggleSelected(id: string, selected: boolean) {
    if (mockMode) {
      setData((prev) =>
        prev
          ? {
              ...prev,
              projects: prev.projects.map((p) => (p.id === id ? { ...p, selected } : p)),
            }
          : prev,
      );
      return;
    }
    setToggleBusyId(id);
    try {
      const updated = await api.patchProject(id, { selected });
      setData((prev) =>
        prev
          ? { ...prev, projects: prev.projects.map((p) => (p.id === id ? updated : p)) }
          : prev,
      );
    } catch (err) {
      if (err instanceof ApiRequestError && err.code === "CONFLICT") {
        showToast("Seven max on the graph — unpick one first");
      } else {
        showToast(err instanceof Error ? err.message : "Update failed");
      }
      await refresh();
    } finally {
      setToggleBusyId(null);
    }
  }

  async function handleWhatWorks(id: string, whatWorks: string) {
    const value = whatWorks.trim() || null;
    const current = data?.projects.find((p) => p.id === id)?.whatWorks ?? null;
    if (value === current) return;

    if (mockMode) {
      setData((prev) =>
        prev
          ? {
              ...prev,
              projects: prev.projects.map((p) => (p.id === id ? { ...p, whatWorks: value } : p)),
            }
          : prev,
      );
      return;
    }

    try {
      const updated = await api.patchProject(id, { whatWorks: value });
      setData((prev) =>
        prev
          ? { ...prev, projects: prev.projects.map((p) => (p.id === id ? updated : p)) }
          : prev,
      );
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Could not save what works");
    }
  }

  async function handleConfession(id: string, confession: string) {
    const value = confession.trim() || null;
    const current = data?.projects.find((p) => p.id === id)?.confession ?? null;
    if (value === current) return;

    if (mockMode) {
      setData((prev) =>
        prev
          ? {
              ...prev,
              projects: prev.projects.map((p) => (p.id === id ? { ...p, confession: value } : p)),
            }
          : prev,
      );
      return;
    }

    try {
      const updated = await api.patchProject(id, { confession: value });
      setData((prev) =>
        prev
          ? { ...prev, projects: prev.projects.map((p) => (p.id === id ? updated : p)) }
          : prev,
      );
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Could not save confession");
    }
  }

  async function handleUnpushed(title: string, description: string) {
    if (mockMode) {
      showToast("Mock mode — unpushed project not sent to API");
      return;
    }
    const created = await api.createUnpushedProject({ title, description });
    setData((prev) => (prev ? { ...prev, projects: [...prev.projects, created] } : prev));
  }

  function upsertMeetup(next: Meetup) {
    upsertMeetupInStore(next);
  }

  async function handleMeetAccept(id: string) {
    setMeetBusyId(id);
    try {
      if (mockMode) {
        const current = meetups.find((m) => m.id === id);
        if (current) {
          upsertMeetupInStore({
            ...current,
            status: "accepted",
            acceptedAt: new Date().toISOString(),
          });
        }
        fxSfxAt(document.querySelector("main") as HTMLElement, "don");
        return;
      }
      const res = await api.respondMeetup(id, { action: "accept" });
      upsertMeetup(res.meetup);
      const main = document.querySelector("main");
      if (main) {
        fxSfxAt(main as HTMLElement, "don");
        fxBurstAt(main as HTMLElement, { r: 48 });
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Could not accept meetup");
    } finally {
      setMeetBusyId(null);
    }
  }

  async function handleMeetDecline(id: string) {
    setMeetBusyId(id);
    try {
      if (mockMode) {
        removeMeetupFromStore(id);
        return;
      }
      const res = await api.respondMeetup(id, { action: "decline" });
      removeMeetupFromStore(res.meetup.id);
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Could not decline meetup");
    } finally {
      setMeetBusyId(null);
    }
  }

  async function handleMeetMet(id: string) {
    setMeetBusyId(id);
    try {
      if (mockMode) {
        const current = meetups.find((m) => m.id === id);
        if (current) {
          upsertMeetupInStore({
            ...current,
            status: "met",
            metAt: new Date().toISOString(),
          });
        }
        return;
      }
      const res = await api.progressMeetup(id, { status: "met" });
      upsertMeetup(res.meetup);
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Could not update meetup");
    } finally {
      setMeetBusyId(null);
    }
  }

  async function handleMeetBuilding(id: string) {
    setMeetBusyId(id);
    try {
      if (mockMode) {
        const current = meetups.find((m) => m.id === id);
        if (current) {
          upsertMeetupInStore({ ...current, status: "building" });
        }
        const main = document.querySelector("main");
        if (main) {
          fxSfxAt(main as HTMLElement, "kachi");
          fxBurstAt(main as HTMLElement, { r: 40 });
        }
        return;
      }
      const res = await api.progressMeetup(id, { status: "building" });
      upsertMeetup(res.meetup);
      const main = document.querySelector("main");
      if (main) {
        fxSfxAt(main as HTMLElement, "kachi");
        fxBurstAt(main as HTMLElement, { r: 40 });
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Could not update meetup");
    } finally {
      setMeetBusyId(null);
    }
  }

  async function handleLogout() {
    if (!mockMode) await api.logout();
    window.location.href = "/";
  }

  if (!data && !loadError) {
    return (
      <main className="sk-page mx-auto min-h-screen w-full max-w-4xl py-8 pt-[max(2rem,env(safe-area-inset-top))]">
        <TopNav />
        <p className="text-muted">Loading your halfbuilt profile…</p>
      </main>
    );
  }

  if (!data) {
    return (
      <main className="sk-page mx-auto min-h-screen w-full max-w-4xl py-8 pt-[max(2rem,env(safe-area-inset-top))]">
        <TopNav />
        <p className="text-reviving">{loadError}</p>
      </main>
    );
  }

  return (
    <>
      <SakugaScripts names={["toggle", "toast", "button"]} paletteBoot />
      <SakugaToastHost ref={toastRef} />

      <main className="sk-page mx-auto min-h-screen w-full max-w-6xl py-8 pt-[max(2rem,env(safe-area-inset-top))] sm:py-10">
        <TopNav user={data.user} onLogout={() => void handleLogout()} />

        {verifyFailed ? (
          <div className="sk-error mb-6">GitHub verification failed, try again.</div>
        ) : null}

        <header className="flex flex-wrap items-center gap-3 border-b border-line pb-5 sm:gap-4">
          <Avatar src={data.user.avatarUrl} login={data.user.login} size="lg" />
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="sk-section-head">@{data.user.login}</h1>
              <Link href="/plans" className="sk-link text-xs">
                {data.user.plan === "elite" ? "Elite" : data.user.plan === "pro" ? "Pro" : "Free"}
              </Link>
              {data.user.verified ? (
                <Pill variant="muted" className="gap-1">
                  <span className="text-accent" aria-hidden>
                    ✓
                  </span>
                  verified
                </Pill>
              ) : null}
            </div>
            {data.user.name ? <p className="sk-prose-muted mt-1">{data.user.name}</p> : null}
            {data.venues.find((venue) => venue.presence === "here") ? (
              <p className="mt-1 text-sm text-muted">here · {data.venues.find((venue) => venue.presence === "here")?.name}</p>
            ) : null}
          </div>
          <div className="flex w-full flex-col items-stretch gap-1 sm:ml-auto sm:w-auto sm:items-end">
            <button
              type="button"
              disabled={refreshing}
              className="join-link-alt inline-flex items-center justify-center gap-2"
              onClick={() => void manualRefresh()}
            >
              <span className={refreshing ? "inline-block spin" : "inline-block"} aria-hidden>
                ↻
              </span>
              Refresh
            </button>
            {updatedAgo != null ? (
              <p className="text-xs text-muted">Last updated {updatedAgo}s ago</p>
            ) : null}
          </div>
        </header>

        <ProfilePlaces
          plan={data.user.plan}
          venues={data.venues}
          chatgptUrl={data.chatgptUrl}
          mock={mockMode}
          onVenues={(venues) => setData({ ...data, venues })}
          onChatgpt={(chatgptUrl) => setData({ ...data, chatgptUrl })}
        />

        <div className="me-body mt-8">
        <MeSectionNav
          tabs={sectionTabs}
          active={activeSection}
          onSelect={(id) => setActiveSection(id)}
        />

        <div className="me-main min-w-0">
        {visibleMeetups.length > 0 ? (
          <section
            id="meetups"
            ref={meetupsSectionRef}
            className="scroll-mt-28 pb-10"
          >
            <h2 className="sk-section-head mb-4">Meetups</h2>
            <MeetupsPanel
              meetups={meetups}
              viewer={data.user}
              busyId={meetBusyId}
              onAccept={(id) => void handleMeetAccept(id)}
              onDecline={(id) => void handleMeetDecline(id)}
              onMet={(id) => void handleMeetMet(id)}
              onBuilding={(id) => void handleMeetBuilding(id)}
              mock={mockMode}
            />
          </section>
        ) : null}

        <section id="me-twins" ref={twinSectionRef} className="scroll-mt-28 pb-10">
          <Kicker>/// MEET YOUR TWINS</Kicker>
          <h2 className="sk-section-head">Meet your twins</h2>
          <p className="sk-prose-muted mt-2">Ranked matches — someone else stopped at the same cliff.</p>
          <input
            type="search"
            value={twinQuery}
            onChange={(e) => setTwinQuery(e.target.value)}
            placeholder="Search twins by label, purpose, login, tags…"
            className="sk-input mt-5"
          />

          <div className="mt-6 flex flex-col gap-5">
            {filteredTwins.length === 0 ? (
              <div className="sk-terminal p-6 text-muted">No twins yet — you&apos;re early. Bring a friend: halfbuilt.solomon.wtf</div>
            ) : (
              twinsToShow.map((twin, i) => (
                <TwinRow
                  key={twin.edgeId}
                  twin={twin}
                  index={i}
                  mockMode={mockMode}
                  meetup={meetupForTwin(meetups, twin)}
                  onMeetupChange={upsertMeetup}
                  onMeetError={showToast}
                  canMessage={mockMode || planCovers(data.user.plan, "pro")}
                />
              ))
            )}
          </div>
          {filteredTwins.length > 5 && !twinQuery.trim() ? (
            <button
              type="button"
              className="sk-link-muted mt-4 text-sm"
              onClick={() => setTwinsExpanded((e) => !e)}
            >
              {twinsExpanded ? "Show fewer twins" : `Show all ${filteredTwins.length} twins`}
            </button>
          ) : null}
        </section>

        <section id="me-projects" ref={projectsSectionRef} className="scroll-mt-28 pb-10">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <Kicker>/// YOUR PROJECTS</Kicker>
              <h2 className="sk-section-head">Your halfbuilts</h2>
              <p className="sk-prose-muted mt-2">
                Up to {planCovers(data.user.plan, "pro") ? "twelve" : "six"} on the graph. Stake to unlock the full Reviewer report.{" "}
                {planCovers(data.user.plan, "pro") ? (
                  "Private repos are included."
                ) : (
                  <Link href="/plans" className="sk-link">
                    Private repos are on Pro.
                  </Link>
                )}
              </p>
            </div>
            <button
              type="button"
              disabled={rescanBusy}
              className="join-link-alt text-sm"
              onClick={() => void handleRescan()}
            >
              {rescanBusy ? "Rescanning…" : "Rescan GitHub"}
            </button>
          </div>

          {selectedReviewed.length > 0 ? (
            <div className="mt-6 flex flex-col gap-5">
              <p className="text-sm text-muted">On the graph ({selectedReviewed.length})</p>
              {selectedReviewed.map((p) => (
                <ProjectCard
                  key={p.id}
                  project={p}
                  verified={data.user.verified}
                  toggleBusy={toggleBusyId === p.id}
                  highlighted={stakeHighlight === p.id}
                  onToggleSelected={(id, sel) => void handleToggleSelected(id, sel)}
                  onConfessionBlur={(id, text) => void handleConfession(id, text)}
                  onWhatWorksBlur={(id, text) => void handleWhatWorks(id, text)}
                />
              ))}
            </div>
          ) : null}

          {moreReviewed.length > 0 ? (
            <div className="mt-6">
              <button
                type="button"
                className="sk-link-muted text-sm"
                onClick={() => setMoreReposOpen((o) => !o)}
              >
                {moreReposOpen ? "Hide" : "Show"} more repos ({moreReviewed.length})
              </button>
              {moreReposOpen ? (
                <div className="mt-4 flex flex-col gap-5">
                  {moreReviewed.map((p) => (
                    <ProjectCard
                      key={p.id}
                      project={p}
                      verified={data.user.verified}
                      toggleBusy={toggleBusyId === p.id}
                      highlighted={stakeHighlight === p.id}
                      onToggleSelected={(id, sel) => void handleToggleSelected(id, sel)}
                      onConfessionBlur={(id, text) => void handleConfession(id, text)}
                      onWhatWorksBlur={(id, text) => void handleWhatWorks(id, text)}
                    />
                  ))}
                </div>
              ) : null}
            </div>
          ) : null}

          {reviewed.length === 0 ? <p className="mt-6 text-muted">No reviewed projects yet.</p> : null}

          {skipped.length > 0 ? (
            <div className="mt-6">
              <button
                type="button"
                onClick={() => setSkippedOpen((o) => !o)}
                className="sk-link-muted text-sm"
              >
                {skippedOpen ? "Hide" : "Show"} skipped ({skipped.length})
              </button>
              {skippedOpen ? (
                <div className="mt-3 flex flex-col gap-3 opacity-85">
                  {skipped.map((p) => (
                    <p key={p.id} className="border border-dashed border-line bg-panel/60 px-4 py-3 text-sm text-muted">
                      {p.title}
                      {p.oneLiner ? ` — ${p.oneLiner}` : ""}
                    </p>
                  ))}
                </div>
              ) : null}
            </div>
          ) : null}

          <div className="mt-8">
            <UnpushedForm onSubmit={handleUnpushed} />
          </div>
        </section>
        </div>
        <MeWhatNowStrip
          meetDone={meetDone}
          stakeDone={stakeDone}
          activeStakeId={activeStake?.id ?? null}
          activeStakeDeadline={activeStake?.deadlineAt ?? null}
          onScrollTwins={() => twinSectionRef.current?.scrollIntoView({ behavior: "smooth", block: "start" })}
          onScrollProjects={() => projectsSectionRef.current?.scrollIntoView({ behavior: "smooth", block: "start" })}
        />
        </div>
      </main>
    </>
  );
}