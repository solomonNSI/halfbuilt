import type { AiSource, ReviewerOutput, TwinPick } from "@halfbuilt/shared";

export type ReviewResult = { review: ReviewerOutput; source: AiSource };

/** Candidate shown to the Reviewer when picking twins for one project. */
export type TwinCandidate = {
  projectId: string;
  ownerLogin: string;
  title: string;
  purpose: string;
  tags: string[];
  stack: string[];
};

export type TwinPickResult = { picks: TwinPick[]; source: AiSource };

export type ReviewerStatus = {
  mode: "openai" | "stub";
  breakerOpenUntil: string | null;
};
