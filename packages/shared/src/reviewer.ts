import { z } from "zod";
import { LookingFor, Stage, Verdict } from "./domain";

/** Structured output of the OpenAI Reviewer for one repo (ADR-005, §0a.3). */
export const ReviewerOutput = z.object({
  verdict: Verdict,
  /** One sentence: what this project is for. */
  purpose: z.string(),
  /** Reviewer's one-line take, shown free on cards. */
  oneLiner: z.string(),
  stage: Stage,
  percentBuilt: z.number().int().min(0).max(100),
  tags: z.array(z.string()).max(5),
  stack: z.array(z.string()).max(8),
  missingToFinish: z.array(z.string()).max(3),
  whyItDied: z.string(),
  finishingPlan: z.array(z.string()).max(5),
  /** One sentence: the collaborator or complementary project that would finish this. */
  otherHalf: z.string(),
  lookingFor: LookingFor,
  /** 0-100: how "halfbuilt" (promising but unfinished) it is, used to pre-select the user's top projects for the graph. */
  halfbuiltScore: z.number().int().min(0).max(100),
});
export type ReviewerOutput = z.infer<typeof ReviewerOutput>;

/** GitHub facts fed to the Reviewer alongside the README (§0a.3: stage from facts). */
export const RepoFacts = z.object({
  repoFullName: z.string(),
  title: z.string(),
  description: z.string().nullable(),
  readme: z.string().nullable(),
  language: z.string().nullable(),
  topics: z.array(z.string()),
  stars: z.number().int(),
  openIssues: z.number().int(),
  pushedAt: z.string().nullable(),
  createdAt: z.string().nullable(),
  commits90d: z.number().int(),
  homepageUrl: z.string().nullable(),
});
export type RepoFacts = z.infer<typeof RepoFacts>;

/** One Reviewer twin pick for a project: shortlist (pgvector or tag overlap) → Reviewer picks 2-3. */
export const TwinPick = z.object({
  projectId: z.string().uuid(),
  /** ≤6 words. */
  label: z.string(),
  whyTalk: z.string(),
  score: z.number().min(0).max(1),
});
export type TwinPick = z.infer<typeof TwinPick>;
