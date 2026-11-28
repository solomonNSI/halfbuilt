import type { AiSource, ReviewerOutput, TwinPick } from "@halfbuilt/shared";

export type ReviewResult = { review: ReviewerOutput; source: AiSource };

export type ReviewOptions = {
  model?: string;
  /** Paid report: richer prompt, longer timeout, no shallow word cap. */
  deep?: boolean;
};

/** Candidate shown to the Reviewer when picking twins for one project. */
export type TwinCandidate = {
  projectId: string;
  ownerLogin: string;
  title: string;
  purpose: string;
  tags: string[];
  stack: string[];
  description?: string | null;
  topics?: string[];
  stage?: "idea" | "mvp" | "stalled" | "shipped" | null;
  pushedAt?: string | null;
  /** "What already works?" */
  whatWorks?: string | null;
  /** "Where did you stop?" */
  stoppedAt?: string | null;
};

export type TwinPickResult = { picks: TwinPick[]; source: AiSource };

export type ReviewerStatus = {
  mode: "openai" | "stub";
  breakerOpenUntil: string | null;
};
