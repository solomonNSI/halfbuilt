import type { AiSource, RepoFacts, ReviewerOutput, TwinPick } from "@halfbuilt/shared";

/**
 * The OpenAI Reviewer.
 * Signatures are fixed: apps/api codes against them.
 */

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

export function isStubMode(): boolean {
  return process.env.HALFBUILT_LLM_STUB === "1" || !process.env.OPENAI_API_KEY;
}

/** Review one repo (README + GitHub facts). Stage rule: no push in 60+ days ⇒ "stalled". */
export async function reviewRepo(facts: RepoFacts): Promise<ReviewResult> {
  throw new Error(`reviewRepo not implemented (${facts.repoFullName})`);
}

/** text-embedding-3-small (1536). Returns null in stub mode / on quota errors. */
export async function embedText(text: string): Promise<number[] | null> {
  void text;
  return null;
}

/** From a shortlist (pgvector top-8 or tag overlap), pick the best 2-3 twins with ≤6-word labels. */
export async function pickTwins(me: TwinCandidate, candidates: TwinCandidate[]): Promise<TwinPickResult> {
  void me;
  void candidates;
  return { picks: [], source: "stub" };
}
