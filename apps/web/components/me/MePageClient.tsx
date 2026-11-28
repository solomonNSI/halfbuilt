"use client";

import type { Meetup, MeResponse } from "@halfbuilt/shared";
import { useSearchParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { api, ApiRequestError } from "@/lib/api";
import { Avatar } from "@/components/ui/Avatar";
import { Pill } from "@/components/ui/Pill";
import { ProjectCard } from "@/components/me/ProjectCard";
import { TwinRow } from "@/components/me/TwinRow";
import { UnpushedForm } from "@/components/me/UnpushedForm";
import { MeetupsPanel } from "@/components/me/MeetupsPanel";
import { meetupForTwin } from "@/components/me/meetupUtils";
import { MOCK_ME, MOCK_MEETUPS } from "@/components/me/mock";
import { SakugaScripts } from "@/components/sakuga/SakugaScripts";
import { SakugaToastHost, type SakugaToastHostHandle } from "@/components/sakuga/SakugaToastHost";
import { Kicker } from "@/components/ui/Kicker";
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

export function MePageClient() {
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
  const [meetups, setMeetups] = useState<Meetup[]>(mockMode ? MOCK_MEETUPS : []);
  const [meetBusyId, setMeetBusyId] = useState<string | null>(null);
  const toastRef = useRef<SakugaToastHostHandle>(null);
  const twinSectionRef = useRef<HTMLElement>(null);
  const ponPlayed = useRef(false);
  const donPlayed = useRef(false);

  const showToast = useCallback((message: string) => {
    toastRef.current?.show(message);
  }, []);

  const refresh = useCallback(async () => {
    if (mockMode) {
      setData(MOCK_ME);
      return;
    }
    try {
      const me = await api.me();
      setData(me);
      setLoadError(null);
    } catch (err) {
      if (err instanceof ApiRequestError && err.code === "UNAUTHENTICATED") {
        window.location.href = "/";
        return;
      }
      setLoadError(err instanceof Error ? err.message : "Could not load profile");
    }
  }, [mockMode]);

  const refreshMeetups = useCallback(async () => {
    if (mockMode) {
      setMeetups(MOCK_MEETUPS);
      return;
    }
    try {
      const res = await api.meetups();
      setMeetups(res.meetups);
    } catch (err) {
      if (err instanceof ApiRequestError && err.status === 501) return;
    }
  }, [mockMode]);

  useEffect(() => {
    void refresh();
    void refreshMeetups();
  }, [refresh, refreshMeetups]);

  useEffect(() => {
    if (mockMode) return;
    const id = window.setInterval(() => void refreshMeetups(), 4000);
    return () => window.clearInterval(id);
  }, [mockMode, refreshMeetups]);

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
    setMeetups((prev) => {
      const rest = prev.filter((m) => m.id !== next.id);
      return [next, ...rest];
    });
  }

  async function handleMeetAccept(id: string) {
    setMeetBusyId(id);
    try {
      if (mockMode) {
        setMeetups((prev) =>
          prev.map((m) =>
            m.id === id ? { ...m, status: "accepted", acceptedAt: new Date().toISOString() } : m,
          ),
        );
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
        setMeetups((prev) => prev.filter((m) => m.id !== id));
        return;
      }
      const res = await api.respondMeetup(id, { action: "decline" });
      setMeetups((prev) => prev.filter((m) => m.id !== res.meetup.id));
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
        setMeetups((prev) =>
          prev.map((m) => (m.id === id ? { ...m, status: "met", metAt: new Date().toISOString() } : m)),
        );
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
        setMeetups((prev) => prev.map((m) => (m.id === id ? { ...m, status: "building" } : m)));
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
      <main className="sk-page mx-auto min-h-screen w-full max-w-4xl py-16 pt-[max(2.5rem,env(safe-area-inset-top))]">
        <p className="text-muted">Loading your halfbuilt profile…</p>
      </main>
    );
  }

  if (!data) {
    return (
      <main className="sk-page mx-auto min-h-screen w-full max-w-4xl py-16 pt-[max(2.5rem,env(safe-area-inset-top))]">
        <p className="text-reviving">{loadError}</p>
      </main>
    );
  }

  return (
    <>
      <SakugaScripts names={["toggle", "toast", "button"]} paletteBoot />
      <SakugaToastHost ref={toastRef} />

      <main className="sk-page mx-auto min-h-screen w-full max-w-4xl py-8 pt-[max(2rem,env(safe-area-inset-top))] sm:py-10">
        {verifyFailed ? (
          <div className="sk-error mb-6">GitHub verification failed, try again.</div>
        ) : null}

        <header className="flex flex-wrap items-center gap-3 border-b-[length:var(--sk-bw)] border-ink pb-6 sm:gap-4 sm:pb-8">
          <Avatar src={data.user.avatarUrl} login={data.user.login} size="lg" />
          <div className="min-w-0 flex-1 basis-[calc(100%-4rem)] sm:basis-auto">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="sk-display text-[clamp(1.5rem,6vw,1.875rem)] break-all">@{data.user.login}</h1>
              {data.user.verified ? (
                <Pill variant="mvp" className="normal-case">
                  verified
                </Pill>
              ) : null}
            </div>
            {data.user.name ? <p className="font-medium text-muted">{data.user.name}</p> : null}
          </div>
          <div className="w-full sm:ml-auto sm:w-auto">
            <sakuga-button type="button" variant="secondary" onClick={() => void handleLogout()}>
              Log out
            </sakuga-button>
          </div>
        </header>

        <MeetupsPanel
          meetups={meetups}
          viewer={data.user}
          busyId={meetBusyId}
          onAccept={(id) => void handleMeetAccept(id)}
          onDecline={(id) => void handleMeetDecline(id)}
          onMet={(id) => void handleMeetMet(id)}
          onBuilding={(id) => void handleMeetBuilding(id)}
        />

        <section ref={twinSectionRef} className="mt-12">
          <Kicker>/// MEET YOUR TWINS</Kicker>
          <h2 className="sk-display text-[clamp(1.75rem,6vw,2.5rem)]">
            Meet your <span className="sk-lime">twins.</span>
          </h2>
          <p className="mt-2 text-sm text-muted">Ranked matches — someone else stopped at the same cliff.</p>
          <input
            type="search"
            value={twinQuery}
            onChange={(e) => setTwinQuery(e.target.value)}
            placeholder="Search twins by label, purpose, login, tags…"
            className="sk-input mt-5"
          />

          <div className="mt-6 flex flex-col gap-5">
            {filteredTwins.length === 0 ? (
              <div className="sk-card p-6 text-muted">
                No twins yet — you&apos;re early. Bring a friend: halfbuilt.solomon.wtf
              </div>
            ) : (
              filteredTwins.map((twin, i) => (
                <TwinRow
                  key={twin.edgeId}
                  twin={twin}
                  index={i}
                  mockMode={mockMode}
                  meetup={meetupForTwin(meetups, twin)}
                  onMeetupChange={upsertMeetup}
                  onMeetError={showToast}
                />
              ))
            )}
          </div>
        </section>

        <section className="mt-14">
          <Kicker>/// YOUR PROJECTS</Kicker>
          <h2 className="sk-display text-[clamp(1.75rem,6vw,2.5rem)]">
            Your <span className="sk-lime">halfbuilts.</span>
          </h2>
          <p className="mt-2 text-sm text-muted">
            Up to seven on the graph. Stake to unlock the full Reviewer report.
          </p>
          <div className="mt-6 flex flex-col gap-5">
            {reviewed.map((p) => (
              <ProjectCard
                key={p.id}
                project={p}
                toggleBusy={toggleBusyId === p.id}
                highlighted={stakeHighlight === p.id}
                onToggleSelected={(id, sel) => void handleToggleSelected(id, sel)}
                onConfessionBlur={(id, text) => void handleConfession(id, text)}
                onWhatWorksBlur={(id, text) => void handleWhatWorks(id, text)}
              />
            ))}
          </div>

          {skipped.length > 0 ? (
            <div className="mt-6">
              <button
                type="button"
                onClick={() => setSkippedOpen((o) => !o)}
                className="text-sm font-bold text-muted hover:text-accent"
              >
                {skippedOpen ? "Hide" : "Show"} skipped ({skipped.length})
              </button>
              {skippedOpen ? (
                <div className="mt-3 flex flex-col gap-3 opacity-85">
                  {skipped.map((p) => (
                    <p key={p.id} className="sk-card border-dashed bg-panel/60 px-4 py-3 text-sm text-muted shadow-none">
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
      </main>
    </>
  );
}