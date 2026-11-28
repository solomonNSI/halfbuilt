import PQueue from "p-queue";
import { embedText, pickTwins, reportModel, reviewRepo, type TwinCandidate } from "@halfbuilt/ai";
import {
  and,
  asc,
  cosineDistance,
  db,
  edges,
  eq,
  inArray,
  isNotNull,
  ne,
  not,
  projects,
  users,
  type Project,
} from "@halfbuilt/db";
import {
  DEFAULT_SELECTED_PROJECTS,
  planCovers,
  EMBEDDING_DIMENSIONS,
  ReviewerOutput,
  type RepoFacts,
  type TwinPick,
} from "@halfbuilt/shared";

const REVIEW_CONCURRENCY = 4;
const SHORTLIST_LIMIT = 8;

/** Tags the Reviewer is told to ignore. They must not fill the shortlist by themselves. */
const GENERIC_TAGS = new Set([
  "ai",
  "agent",
  "agents",
  "api",
  "app",
  "gpt",
  "javascript",
  "llm",
  "llms",
  "next",
  "next.js",
  "nextjs",
  "openai",
  "react",
  "typescript",
  "web",
]);

export type PipelineProgress = { processed: number; total: number; message: string };

type StoredPick = {
  projectId: string;
  label: string;
  whyTalk: string | null;
  score: number;
};

/**
 * Review pending projects, pre-select the top DEFAULT_SELECTED_PROJECTS when the user has none selected,
 * then refresh twin edges for their selected projects.
 */
export async function reviewAndLinkUser(
  userId: string,
  onProgress: (progress: PipelineProgress) => Promise<void> | void,
): Promise<void> {
  const [owner] = await db.select({ plan: users.plan }).from(users).where(eq(users.id, userId)).limit(1);
  const reviewWith = owner && planCovers(owner.plan, "pro") ? reportModel() : undefined;
  const pending = await db
    .select()
    .from(projects)
    .where(and(eq(projects.userId, userId), eq(projects.scanStatus, "pending")));
  const total = pending.length;
  let processed = 0;

  if (total === 0) {
    await onProgress({ processed: 0, total: 0, message: "No pending projects" });
  } else {
    const queue = new PQueue({ concurrency: REVIEW_CONCURRENCY });
    const tasks = pending.map((project) =>
      queue.add(async () => {
        let message = project.title;
        try {
          message = await reviewProject(project, reviewWith);
        } catch (err) {
          message = `Failed ${project.repoFullName ?? project.title}`;
          console.error(message, err instanceof Error ? err.message : err);
          try {
            await db.update(projects).set({ scanStatus: "failed", selected: false }).where(eq(projects.id, project.id));
          } catch (updateErr) {
            console.error(
              "failed to mark project failed",
              updateErr instanceof Error ? updateErr.message : updateErr,
            );
          }
        }
        processed += 1;
        await onProgress({ processed, total, message });
      }),
    );
    await Promise.all(tasks);
  }

  await selectTopIfNeeded(userId);
  await onProgress({ processed: total, total, message: "Linking twins" });
  await linkUserProjects(userId);
}

/** Recompute twin edges for one user's currently selected, reviewed projects. */
export async function linkUserProjects(userId: string): Promise<void> {
  const owned = await db.select().from(projects).where(eq(projects.userId, userId));
  const active = owned.filter((project) => project.selected && project.scanStatus === "reviewed");
  const inactiveIds = owned
    .filter((project) => !project.selected || project.scanStatus !== "reviewed")
    .map((project) => project.id);

  if (inactiveIds.length > 0) {
    await db
      .delete(edges)
      .where(and(inArray(edges.aProjectId, inactiveIds), eq(edges.kind, "twin")));
  }

  const [owner] = await db
    .select({ login: users.githubLogin })
    .from(users)
    .where(eq(users.id, userId))
    .limit(1);
  const ownerLogin = owner?.login ?? "unknown";

  // Each project only rewrites its own outgoing edges; OpenAI concurrency is capped inside @halfbuilt/ai.
  await Promise.all(
    active.map(async (project) => {
      try {
        await linkProject(project, ownerLogin);
      } catch (err) {
        console.error(
          `link failed ${project.repoFullName ?? project.title}`,
          err instanceof Error ? err.message : err,
        );
      }
    }),
  );
}

/** Re-run linking for every user who has at least one selected, reviewed project. */
export async function relinkAll(): Promise<void> {
  const rows = await db
    .selectDistinct({ userId: projects.userId })
    .from(projects)
    .where(and(eq(projects.selected, true), eq(projects.scanStatus, "reviewed")));
  for (const row of rows) {
    await linkUserProjects(row.userId);
  }
}

async function reviewProject(project: Project, model?: string): Promise<string> {
  const result = await reviewRepo(toFacts(project), model ? { model } : undefined);
  const parsed = ReviewerOutput.safeParse(result.review);
  if (!parsed.success) throw new Error("Reviewer returned an invalid payload");
  if (result.source !== "openai" && result.source !== "stub") {
    throw new Error("Reviewer returned an invalid source");
  }

  const review = parsed.data;
  const scanStatus = scanStatusForVerdict(review.verdict);
  const embedding = await embedProject(project, review.purpose, review.tags, review.stack);

  await db
    .update(projects)
    .set({
      review,
      reviewSource: result.source,
      verdict: review.verdict,
      purpose: review.purpose,
      oneLiner: review.oneLiner,
      stage: review.stage,
      percentBuilt: review.percentBuilt,
      halfbuiltScore: review.halfbuiltScore,
      tags: review.tags,
      stack: review.stack,
      scanStatus,
      readmeText: null,
      embedding,
      ...(scanStatus === "skipped" ? { selected: false } : {}),
    })
    .where(eq(projects.id, project.id));

  return `${scanStatus} ${project.title}`;
}

async function embedProject(
  project: Project,
  purpose: string,
  tags: string[],
  stack: string[],
): Promise<number[] | null> {
  const text = [purpose, tags.join(" "), stack.join(" ")].filter((part) => part.trim().length > 0).join("\n");
  if (!text) return null;
  try {
    const vector = await embedText(text);
    if (!vector || vector.length !== EMBEDDING_DIMENSIONS) return null;
    return vector;
  } catch (err) {
    console.error(
      `embed failed ${project.repoFullName ?? project.title}`,
      err instanceof Error ? err.message : err,
    );
    return null;
  }
}

function scanStatusForVerdict(verdict: ReviewerOutput["verdict"]): "reviewed" | "skipped" {
  switch (verdict) {
    case "boilerplate":
    case "empty":
      return "skipped";
    case "real":
      return "reviewed";
    default: {
      const neverVerdict: never = verdict;
      throw new Error(`Unexpected verdict ${String(neverVerdict)}`);
    }
  }
}

function toFacts(project: Project): RepoFacts {
  return {
    repoFullName: project.repoFullName ?? project.title,
    title: project.title,
    description: project.description,
    readme: project.readmeText,
    language: project.language,
    topics: project.topics,
    stars: project.stars,
    openIssues: project.openIssues,
    pushedAt: project.ghPushedAt ? project.ghPushedAt.toISOString() : null,
    createdAt: project.ghCreatedAt ? project.ghCreatedAt.toISOString() : null,
    commits90d: project.commits90d,
    homepageUrl: project.homepageUrl,
  };
}

/** First scan only: the user has not chosen yet, so take the most halfbuilt reviewed repos. */
async function selectTopIfNeeded(userId: string): Promise<void> {
  const [already] = await db
    .select({ id: projects.id })
    .from(projects)
    .where(and(eq(projects.userId, userId), eq(projects.selected, true)))
    .limit(1);
  if (already) return;

  const reviewed = await db
    .select({ id: projects.id, score: projects.halfbuiltScore })
    .from(projects)
    .where(and(eq(projects.userId, userId), eq(projects.scanStatus, "reviewed")));
  reviewed.sort((a, b) => (b.score ?? -1) - (a.score ?? -1) || a.id.localeCompare(b.id));
  const ids = reviewed.slice(0, DEFAULT_SELECTED_PROJECTS).map((row) => row.id);
  if (ids.length === 0) return;
  await db.update(projects).set({ selected: true }).where(inArray(projects.id, ids));
}

async function linkProject(project: Project, ownerLogin: string): Promise<void> {
  const candidates = await shortlistFor(project);
  if (candidates.length === 0) return;

  const result = await pickTwins(toCandidate(project, ownerLogin), candidates);
  const allowed = new Set(candidates.map((candidate) => candidate.projectId));
  const picks = normalizePicks(result.picks, allowed);
  const source = result.source === "openai" ? "openai" : "stub";

  await db.transaction(async (tx) => {
    for (const pick of picks) {
      await tx
        .insert(edges)
        .values({
          aProjectId: project.id,
          bProjectId: pick.projectId,
          kind: "twin",
          score: pick.score,
          label: pick.label,
          whyTalk: pick.whyTalk,
          source,
        })
        .onConflictDoUpdate({
          target: [edges.aProjectId, edges.bProjectId, edges.kind],
          set: {
            score: pick.score,
            label: pick.label,
            whyTalk: pick.whyTalk,
            source,
          },
        });
    }

    const keepIds = picks.map((pick) => pick.projectId);
    if (keepIds.length === 0) {
      await tx.delete(edges).where(and(eq(edges.aProjectId, project.id), eq(edges.kind, "twin")));
      return;
    }
    await tx
      .delete(edges)
      .where(
        and(eq(edges.aProjectId, project.id), eq(edges.kind, "twin"), not(inArray(edges.bProjectId, keepIds))),
      );
  });
}

async function shortlistFor(project: Project): Promise<TwinCandidate[]> {
  const embedding = Array.isArray(project.embedding) ? project.embedding : null;
  if (embedding && embedding.length === EMBEDDING_DIMENSIONS) {
    const nearest = await db
      .select({ project: projects, ownerLogin: users.githubLogin })
      .from(projects)
      .innerJoin(users, eq(users.id, projects.userId))
      .where(and(otherOwners(project), isNotNull(projects.embedding)))
      .orderBy(asc(cosineDistance(projects.embedding, embedding)))
      .limit(SHORTLIST_LIMIT);
    if (nearest.length > 0) {
      return nearest.map((row) => toCandidate(row.project, row.ownerLogin));
    }
  }
  return overlapShortlist(project);
}

function otherOwners(project: Project) {
  return and(
    eq(projects.selected, true),
    eq(projects.scanStatus, "reviewed"),
    ne(projects.userId, project.userId),
    ne(projects.id, project.id),
  );
}

async function overlapShortlist(project: Project): Promise<TwinCandidate[]> {
  const rows = await db
    .select({ project: projects, ownerLogin: users.githubLogin })
    .from(projects)
    .innerJoin(users, eq(users.id, projects.userId))
    .where(otherOwners(project));

  const ranked = rows
    .map((row) => ({ row, score: overlapScore(project, row.project) }))
    .sort((a, b) => b.score - a.score || a.row.project.id.localeCompare(b.row.project.id));
  const positive = ranked.filter((row) => row.score > 0);
  const chosen = (positive.length > 0 ? positive : ranked).slice(0, SHORTLIST_LIMIT);
  return chosen.map((row) => toCandidate(row.row.project, row.row.ownerLogin));
}

function overlapScore(a: { tags: string[]; stack: string[] }, b: { tags: string[]; stack: string[] }): number {
  return tokenOverlap(a.tags, b.tags, 0) * 3 + tokenOverlap(a.stack, b.stack, 0.25);
}

function tokenOverlap(left: string[], right: string[], genericWeight: number): number {
  const weights = new Map<string, number>();
  for (const raw of left) {
    const token = raw.trim().toLowerCase();
    if (!token) continue;
    const weight = GENERIC_TAGS.has(token) ? genericWeight : 1;
    weights.set(token, Math.max(weights.get(token) ?? 0, weight));
  }
  let score = 0;
  const seen = new Set<string>();
  for (const raw of right) {
    const token = raw.trim().toLowerCase();
    if (!token || seen.has(token)) continue;
    seen.add(token);
    score += weights.get(token) ?? 0;
  }
  return score;
}

function toCandidate(project: Project, ownerLogin: string): TwinCandidate {
  return {
    projectId: project.id,
    ownerLogin,
    title: project.title,
    purpose: project.purpose ?? "",
    tags: project.tags,
    stack: project.stack,
    whatWorks: project.whatWorks,
    stoppedAt: project.confession,
  };
}

function normalizePicks(picks: TwinPick[], allowed: Set<string>): StoredPick[] {
  const best = new Map<string, StoredPick>();
  for (const pick of picks) {
    if (!allowed.has(pick.projectId)) continue;
    const label = pick.label.trim().replace(/\s+/g, " ").slice(0, 80);
    const score = clampScore(pick.score);
    if (!label || score === null) continue;
    const stored: StoredPick = {
      projectId: pick.projectId,
      label,
      whyTalk: pick.whyTalk.trim() ? pick.whyTalk.trim() : null,
      score,
    };
    const prev = best.get(pick.projectId);
    if (!prev || stored.score > prev.score) best.set(pick.projectId, stored);
  }
  return [...best.values()];
}

function clampScore(score: number): number | null {
  if (!Number.isFinite(score)) return null;
  return Math.min(1, Math.max(0, score));
}
