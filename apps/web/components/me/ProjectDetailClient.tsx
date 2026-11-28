"use client";

import type { ProjectDetailResponse } from "@halfbuilt/shared";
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
      <main className="mx-auto max-w-3xl px-6 py-16">
        <p className="text-muted">Loading project…</p>
      </main>
    );
  }

  if (!data) {
    return (
      <main className="mx-auto max-w-3xl px-6 py-16">
        <p className="text-reviving">{error}</p>
        <Link href="/me" className="sk-link mt-4 inline-block">
          ← Back to /me
        </Link>
      </main>
    );
  }

  const { project, owner, twins, report } = data;

  return (
    <>
      <SakugaScripts names={["checkbox"]} />
      <main className="mx-auto max-w-3xl px-6 py-10">
        <Link href="/me" className="text-sm font-bold italic text-muted hover:text-accent">
          ← Your projects
        </Link>

        <header className="mt-6 flex flex-wrap items-start gap-4">
          <Avatar src={owner.avatarUrl} login={owner.login} size="lg" />
          <div>
            <h1 className="sk-display text-4xl">{project.title}</h1>
            <p className="font-medium italic text-muted">
              @{owner.login}
              {project.repoFullName ? ` · ${project.repoFullName}` : ""}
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
            <h2 className="sk-display text-3xl">Twins</h2>
            <div className="mt-4 flex flex-col gap-5">
              {twins.map((t, i) => (
                <TwinRow key={t.edgeId} twin={t} index={i} />
              ))}
            </div>
          </section>
        ) : null}

        <section className="mt-12">
          <h2 className="sk-display text-3xl">Reviewer report</h2>
          {report ? (
            <Card className="mt-5 space-y-6">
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
            <div className="sk-card mt-5 p-6 text-muted">
              Full Reviewer report unlocks when you stake to revive.
            </div>
          )}
        </section>
      </main>
    </>
  );
}