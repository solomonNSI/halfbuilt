"use client";

import type { ProjectSummary } from "@halfbuilt/shared";

/** Props are fixed: rendered on /me for each of the user's projects. */
export function StakeButton({ project }: { project: ProjectSummary }) {
  return (
    <button type="button" disabled className="rounded-md border border-line px-3 py-1.5 text-sm text-muted">
      Stake €5 to revive {project.title}
    </button>
  );
}
