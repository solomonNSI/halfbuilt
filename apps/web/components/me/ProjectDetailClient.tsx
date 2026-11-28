"use client";

import type { ProjectDetailResponse, UserPublic } from "@halfbuilt/shared";
import { planCovers } from "@halfbuilt/shared";
import Link from "next/link";
import { useParams, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { api, ApiRequestError } from "@/lib/api";
import { Avatar } from "@/components/ui/Avatar";
import { Card } from "@/components/ui/Card";
import { Pill } from "@/components/ui/Pill";
import { ProgressBar } from "@/components/ui/ProgressBar";
import { TwinRow } from "@/components/me/TwinRow";
import { MOCK_PROJECT_DETAIL, MOCK_PROJECT_ID } from "@/components/me/mock";
import { Kicker } from "@/components/ui/Kicker";
import { TopNav } from "@/components/ui/TopNav";
import { SakugaScripts } from "@/components/sakuga/SakugaScripts";

export function ProjectDetailClient() {
  const params = useParams();
  const searchParams = useSearchParams();
  const mockMode = searchParams.get("mock") === "1";
  const id = typeof params.id === "string" ? params.id : "";

  const [data, setData] = useState<ProjectDetailResponse | null>(
    mockMode && (id === MOCK_PROJECT_ID || !id) ? MOCK_PROJECT_DETAIL : null,
  );
  const [error, setError] = useState<string | null>(null);
  const [viewer, setViewer] = useState<UserPublic | null>(null);

  useEffect(() => {
    if (mockMode) {
      setViewer(MOCK_PROJECT_DETAIL.owner);
      return;
    }
    void api
      .me()
      .then((me) => setViewer(me.user))
      .catch((err: unknown) => {
        if (err instanceof ApiRequestError && err.code === "UNAUTHENTICATED") {
          setViewer(null);
        }
      });
  }, [mockMode]);

  useEffect(() => {
    if (mockMode) {
      setData(MOCK_PROJECT_DETAIL);
      return;
    }
    if (!id) return;

    api
      .project(id)
      .then(setData)
      .catch((err: unknown) => {
        if (err instanceof ApiRequestError && err.code === "NOT_FOUND") {
          setError("Project not found");
        } else {
          setError(err instanceof Error ? err.message : "Could not load project");
        }
      });
  }, [id, mockMode]);

  if (!data && !error) {
    return (
      <main className="sk-page mx-auto w-full max-w-3xl py-8 pt-[max(2rem,env(safe-area-inset-top))]">
        <TopNav user={viewer} />
        <p className="text-muted">Loading project…</p>
      </main>
    );
  }

  if (!data) {
    return (
      <main className="sk-page mx-auto w-full max-w-3xl py-8 pt-[max(2rem,env(safe-area-inset-top))]">
        <TopNav user={viewer} />
        <p className="text-reviving">{error}</p>
        <Link href="/me" className="sk-link mt-4 inline-block">
          ← Back to /me
        </Link>
      </main>
    );
  }

  const { project, owner, twins, report } = data;
  const isOwner = viewer?.id === project.userId;
  const meHref = mockMode ? "/me?mock=1" : "/me";
  const backHref = isOwner ? meHref : viewer ? meHref : "/graph";
  const backLabel = isOwner ? "← Your projects" : viewer ? "← Me" : "← Graph";

  return (
    <>
      <SakugaScripts names={["checkbox"]} paletteBoot />
      <main className="sk-page mx-auto w-full max-w-3xl py-8 pt-[max(2rem,env(safe-area-inset-top))] sm:py-10">
        <TopNav user={viewer} />
        <Link href={backHref} className="sk-link text-sm">
          {backLabel}
        </Link>

        <Kicker className="mt-6">/// PROJECT</Kicker>

        <header className="mt-2 flex flex-wrap items-start gap-3 sm:gap-4">
          <Avatar src={owner.avatarUrl} login={owner.login} size="lg" />
          <div className="min-w-0 flex-1">
            <h1 className="sk-display break-words text-[clamp(1.75rem,6vw,2.5rem)]">{project.title}</h1>
            <p className="break-words font-medium text-muted">
              @{owner.login}
              {project.repoFullName ? (
                <span className="break-all"> · {project.repoFullName}</span>
              ) : null}
            </p>
            {project.stage ? (
              <div className="mt-2">
                <Pill variant={project.stage}>{project.stage}</Pill>
              </div>
            ) : null}
          </div>
        </header>

        {project.purpose ? <p className="mt-6 text-lg text-fg">{project.purpose}</p> : null}
        {project.oneLiner ? <p className="mt-2 text-muted">{project.oneLiner}</p> : null}

        {project.percentBuilt != null ? (
          <div className="mt-6">
            <ProgressBar value={project.percentBuilt} label="Built" />
          </div>
        ) : null}

        {twins.length > 0 ? (
          <section className="mt-12">
            <h2 className="sk-section-head">Twins</h2>
            <div className="mt-4 flex flex-col gap-5">
              {twins.map((t, i) => (
                <TwinRow
                  key={t.edgeId}
                  twin={t}
                  index={i}
                  mockMode={mockMode}
                  ownerView={isOwner}
                  canMessage={viewer ? planCovers(viewer.plan, "pro") : false}
                  focusProjectId={project.id}
                />
              ))}
            </div>
          </section>
        ) : null}

        <section className="mt-12">
          <h2 className="sk-section-head">Reviewer report</h2>
          {report ? (
            <Card className="mt-5 space-y-6" filename="report.md" tag="REVIEWER">
              <div>
                <h3 className="text-xs font-extrabold uppercase tracking-widest text-muted">Missing to finish</h3>
                <ul className="mt-3 flex flex-col gap-2">
                  {report.missingToFinish.map((item) => (
                    <li key={item}>
                      <sakuga-checkbox checked disabled>
                        {item}
                      </sakuga-checkbox>
                    </li>
                  ))}
                </ul>
              </div>
              <div>
                <h3 className="text-xs font-extrabold uppercase tracking-widest text-muted">Why it died</h3>
                <p className="mt-2 text-sm leading-relaxed text-fg">{report.whyItDied}</p>
              </div>
              <div>
                <h3 className="text-xs font-extrabold uppercase tracking-widest text-muted">Finishing plan</h3>
                <ol className="mt-3 flex flex-col gap-2">
                  {report.finishingPlan.map((step) => (
                    <li key={step}>
                      <sakuga-checkbox checked disabled>
                        {step}
                      </sakuga-checkbox>
                    </li>
                  ))}
                </ol>
              </div>
              <div>
                <h3 className="text-xs font-extrabold uppercase tracking-widest text-muted">Other half</h3>
                <p className="mt-2 text-sm leading-relaxed text-fg">{report.otherHalf}</p>
              </div>
            </Card>
          ) : (
            <div className="sk-terminal mt-5 p-6 text-muted">
              Full Reviewer report unlocks when you stake to revive.
            </div>
          )}
        </section>
      </main>
    </>
  );
}