"use client";

import type { ProjectSummary } from "@halfbuilt/shared";
import Link from "next/link";
import { StakeButton } from "@/components/stake/StakeButton";
import { Countdown } from "@/components/ui/Countdown";
import { Pill } from "@/components/ui/Pill";
import { ProgressBar } from "@/components/ui/ProgressBar";

type ProjectCardProps = {
  project: ProjectSummary;
  onToggleSelected: (id: string, selected: boolean) => void;
  onConfessionBlur: (id: string, confession: string) => void;
  toggleBusy?: boolean;
};

export function ProjectCard({ project, onToggleSelected, onConfessionBlur, toggleBusy }: ProjectCardProps) {
  const pct = project.percentBuilt ?? 0;
  const reviving = project.activeStake?.status === "active";

  return (
    <div className="rounded-xl border border-line bg-panel p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <Link href={`/p/${project.id}`} className="text-lg font-semibold text-fg hover:text-accent">
            {project.title}
          </Link>
          {project.stage ? (
            <p className="mt-1">
              <Pill variant={project.stage}>{project.stage}</Pill>
            </p>
          ) : null}
        </div>
        <label className="flex cursor-pointer items-center gap-2 text-sm text-muted">
          <input
            type="checkbox"
            checked={project.selected}
            disabled={toggleBusy}
            onChange={(e) => onToggleSelected(project.id, e.target.checked)}
            className="h-4 w-4 rounded border-line accent-accent"
          />
          On graph
        </label>
      </div>

      {project.percentBuilt != null ? (
        <div className="mt-4">
          <ProgressBar value={pct} label="Built" />
        </div>
      ) : null}

      {project.oneLiner ? <p className="mt-3 text-sm text-muted">{project.oneLiner}</p> : null}

      {project.tags.length > 0 ? (
        <div className="mt-3 flex flex-wrap gap-1.5">
          {project.tags.map((tag) => (
            <Pill key={tag} variant="muted">
              {tag}
            </Pill>
          ))}
        </div>
      ) : null}

      <div className="mt-4">
        <label className="text-xs font-medium uppercase tracking-wide text-muted">Why did it die?</label>
        <textarea
          key={project.id}
          defaultValue={project.confession ?? ""}
          maxLength={280}
          rows={2}
          placeholder="Optional confession…"
          onBlur={(e) => onConfessionBlur(project.id, e.target.value)}
          className="mt-1 w-full resize-none rounded-lg border border-line bg-bg px-3 py-2 text-sm text-fg placeholder:text-muted focus:border-accent focus:outline-none"
        />
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-3">
        <StakeButton project={project} />
        {reviving && project.activeStake ? (
          <>
            <Countdown deadlineAt={project.activeStake.deadlineAt} prefix="reviving" />
            <Link href={`/stake/${project.activeStake.id}`} className="text-sm text-accent hover:underline">
              Stake details →
            </Link>
          </>
        ) : null}
      </div>
    </div>
  );
}