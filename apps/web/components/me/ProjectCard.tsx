"use client";

import type { ProjectSummary } from "@halfbuilt/shared";
import Link from "next/link";
import { StakeButton } from "@/components/stake/StakeButton";
import { Countdown } from "@/components/ui/Countdown";
import { Pill } from "@/components/ui/Pill";
import { ProgressBar } from "@/components/ui/ProgressBar";
import { GraphToggle } from "@/components/sakuga/GraphToggle";
import { SkCard } from "@/components/sakuga/SkCard";

type ProjectCardProps = {
  project: ProjectSummary;
  onToggleSelected: (id: string, selected: boolean) => void;
  onConfessionBlur: (id: string, confession: string) => void;
  onWhatWorksBlur: (id: string, whatWorks: string) => void;
  toggleBusy?: boolean;
  highlighted?: boolean;
  verified?: boolean;
};

export function ProjectCard({
  project,
  onToggleSelected,
  onConfessionBlur,
  onWhatWorksBlur,
  toggleBusy,
  highlighted,
  verified,
}: ProjectCardProps) {
  const pct = project.percentBuilt ?? 0;
  const reviving = project.activeStake?.status === "active";

  return (
    <SkCard
      id={`project-${project.id}`}
      filename="project.md"
      tag="LOCAL"
      className={highlighted ? "sk-stake-pulse" : ""}
    >
      <div className="flex flex-col gap-4 sm:flex-row sm:flex-wrap sm:items-start sm:justify-between">
        <div className="min-w-0 flex-1">
          <Link href={`/p/${project.id}`} className="sk-prose break-words font-semibold">
            {project.title}
          </Link>
          {project.stage ? (
            <p className="mt-2">
              <Pill variant={project.stage}>{project.stage}</Pill>
            </p>
          ) : null}
        </div>
        <div className="shrink-0 border-t border-line pt-3 sm:border-t-0 sm:pt-0">
          <GraphToggle
            checked={project.selected}
            disabled={toggleBusy}
            onChange={(sel) => onToggleSelected(project.id, sel)}
          />
        </div>
      </div>

      {project.percentBuilt != null ? (
        <div className="mt-4">
          <ProgressBar value={pct} label="Built" />
        </div>
      ) : null}

      {project.oneLiner ? <p className="sk-body mt-3 text-muted">{project.oneLiner}</p> : null}

      {project.tags.length > 0 ? (
        <div className="mt-3 flex flex-wrap gap-1.5">
          {project.tags.map((tag) => (
            <Pill key={tag} variant="muted">
              {tag}
            </Pill>
          ))}
        </div>
      ) : null}

      <div className="mt-4 space-y-4">
        <label className="block">
          <span className="text-[10px] font-bold uppercase tracking-widest text-muted">What already works?</span>
          <textarea
            key={`${project.id}-works`}
            defaultValue={project.whatWorks ?? ""}
            maxLength={280}
            rows={2}
            placeholder="What runs today?"
            onBlur={(e) => onWhatWorksBlur(project.id, e.target.value)}
            className="sk-textarea mt-2"
          />
        </label>
        <label className="block">
          <span className="text-[10px] font-bold uppercase tracking-widest text-muted">Where did you stop?</span>
          <textarea
            key={`${project.id}-stop`}
            defaultValue={project.confession ?? ""}
            maxLength={280}
            rows={2}
            placeholder="Where did momentum die?"
            onBlur={(e) => onConfessionBlur(project.id, e.target.value)}
            className="sk-textarea mt-2"
          />
        </label>
      </div>

      <div className="mt-4 flex flex-col gap-4 sm:flex-row sm:flex-wrap sm:items-start sm:gap-3">
        <div className="sk-stake-slot">
          <StakeButton project={project} verified={verified} />
        </div>
        {reviving && project.activeStake ? (
          <>
            <Countdown deadlineAt={project.activeStake.deadlineAt} prefix="reviving" />
            <Link href={`/stake/${project.activeStake.id}`} className="sk-link text-sm">
              Stake details →
            </Link>
          </>
        ) : null}
      </div>
    </SkCard>
  );
}