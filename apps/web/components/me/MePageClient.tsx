"use client";

import type { MeResponse } from "@halfbuilt/shared";
import { useSearchParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";
import { api, ApiRequestError } from "@/lib/api";
import { Avatar } from "@/components/ui/Avatar";
import { Pill } from "@/components/ui/Pill";
import { Toast } from "@/components/ui/Toast";
import { ProjectCard } from "@/components/me/ProjectCard";
import { TwinRow } from "@/components/me/TwinRow";
import { UnpushedForm } from "@/components/me/UnpushedForm";
import { MOCK_ME } from "@/components/me/mock";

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

  const [data, setData] = useState<MeResponse | null>(mockMode ? MOCK_ME : null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [twinQuery, setTwinQuery] = useState("");
  const [toast, setToast] = useState<string | null>(null);
  const [toggleBusyId, setToggleBusyId] = useState<string | null>(null);
  const [skippedOpen, setSkippedOpen] = useState(false);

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

  useEffect(() => {
    void refresh();
  }, [refresh]);

  useEffect(() => {
    if (mockMode || !data || !shouldPoll(data)) return;
    const id = window.setInterval(() => void refresh(), 5000);
    return () => window.clearInterval(id);
  }, [mockMode, data, refresh]);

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
        prev ? { ...prev, projects: prev.projects.map((p) => (p.id === id ? updated : p)) } : prev,
      );
    } catch (err) {
      if (err instanceof ApiRequestError && err.code === "CONFLICT") {
        setToast("Max 3 on the graph — unpick one first");
      } else {
        setToast(err instanceof Error ? err.message : "Update failed");
      }
    } finally {
      setToggleBusyId(null);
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
        prev ? { ...prev, projects: prev.projects.map((p) => (p.id === id ? updated : p)) } : prev,
      );
    } catch (err) {
      setToast(err instanceof Error ? err.message : "Could not save confession");
    }
  }

  async function handleUnpushed(title: string, description: string) {
    if (mockMode) {
      setToast("Mock mode — unpushed project not sent to API");
      return;
    }
    const created = await api.createUnpushedProject({ title, description });
    setData((prev) => (prev ? { ...prev, projects: [...prev.projects, created] } : prev));
  }

  async function handleLogout() {
    if (!mockMode) await api.logout();
    window.location.href = "/";
  }

  if (!data && !loadError) {
    return (
      <main className="mx-auto min-h-screen max-w-4xl px-6 py-16">
        <p className="text-muted">Loading your halfbuilt profile…</p>
      </main>
    );
  }

  if (!data) {
    return (
      <main className="mx-auto min-h-screen max-w-4xl px-6 py-16">
        <p className="text-reviving">{loadError}</p>
      </main>
    );
  }

  return (
    <main className="mx-auto min-h-screen max-w-4xl px-6 py-10">
      {verifyFailed ? (
        <div className="mb-6 rounded-lg border border-reviving/50 bg-reviving/10 px-4 py-3 text-sm text-fg">
          GitHub verification failed, try again.
        </div>
      ) : null}

      <header className="flex flex-wrap items-center gap-4 border-b border-line pb-8">
        <Avatar src={data.user.avatarUrl} login={data.user.login} size="lg" />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-2xl font-semibold">@{data.user.login}</h1>
            {data.user.verified ? (
              <Pill variant="mvp" className="normal-case">
                verified
              </Pill>
            ) : null}
          </div>
          {data.user.name ? <p className="text-muted">{data.user.name}</p> : null}
        </div>
        <button
          type="button"
          onClick={() => void handleLogout()}
          className="rounded-lg border border-line px-4 py-2 text-sm text-muted hover:border-fg hover:text-fg"
        >
          Log out
        </button>
      </header>

      <section className="mt-12">
        <h2 className="text-3xl font-semibold tracking-tight">Your twins</h2>
        <p className="mt-1 text-muted">Ranked matches — someone else stopped at the same cliff.</p>
        <input
          type="search"
          value={twinQuery}
          onChange={(e) => setTwinQuery(e.target.value)}
          placeholder="Search twins by label, purpose, login, tags…"
          className="mt-4 w-full rounded-xl border border-line bg-panel px-4 py-3 text-base text-fg placeholder:text-muted focus:border-accent focus:outline-none"
        />

        <div className="mt-6 flex flex-col gap-4">
          {filteredTwins.length === 0 ? (
            <p className="rounded-xl border border-line bg-panel p-6 text-muted">
              No twins yet — you&apos;re early. Bring a friend: halfbuilt.solomon.wtf
            </p>
          ) : (
            filteredTwins.map((twin) => <TwinRow key={twin.edgeId} twin={twin} />)
          )}
        </div>
      </section>

      <section className="mt-14">
        <h2 className="text-3xl font-semibold tracking-tight">Your projects</h2>
        <p className="mt-1 text-muted">Pick up to three for the graph. Stake to unlock the full Reviewer report.</p>
        <div className="mt-6 flex flex-col gap-4">
          {reviewed.map((p) => (
            <ProjectCard
              key={p.id}
              project={p}
              toggleBusy={toggleBusyId === p.id}
              onToggleSelected={(id, sel) => void handleToggleSelected(id, sel)}
              onConfessionBlur={(id, text) => void handleConfession(id, text)}
            />
          ))}
        </div>

        {skipped.length > 0 ? (
          <div className="mt-6">
            <button
              type="button"
              onClick={() => setSkippedOpen((o) => !o)}
              className="text-sm text-muted hover:text-fg"
            >
              {skippedOpen ? "Hide" : "Show"} skipped ({skipped.length})
            </button>
            {skippedOpen ? (
              <div className="mt-3 flex flex-col gap-3 opacity-80">
                {skipped.map((p) => (
                  <p key={p.id} className="rounded-lg border border-line bg-panel/60 px-4 py-3 text-sm text-muted">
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

      {toast ? <Toast message={toast} onDismiss={() => setToast(null)} /> : null}
    </main>
  );
}