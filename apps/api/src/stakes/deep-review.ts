import { reviewRepo, type ReviewResult } from "@halfbuilt/ai";
import { db, eq, projects, type Project } from "@halfbuilt/db";
import { README_MAX_CHARS, RepoFacts, ReviewerOutput, type RepoFacts as Facts } from "@halfbuilt/shared";
import { env } from "../env";
import { isDeepReview } from "../lib/serialize";

const inFlight = new Set<string>();

type DeepReview = (facts: Facts, options?: { deep?: boolean }) => Promise<ReviewResult>;

/** Always forwards `{ deep: true }`. Current `reviewRepo` ignores unknown extra args until that options parameter lands. */
async function reviewDeep(facts: Facts): Promise<ReviewResult> {
  const run = reviewRepo as DeepReview;
  return run(facts, { deep: true });
}

function ghHeaders(): Record<string, string> {
  return {
    authorization: `Bearer ${env.GITHUB_TOKEN}`,
    accept: "application/vnd.github+json",
    "user-agent": "halfbuilt",
    "x-github-api-version": "2022-11-28",
  };
}

function repoPath(repoFullName: string): string | null {
  const [owner, repo, extra] = repoFullName.split("/");
  if (!owner || !repo || extra) return null;
  return `${encodeURIComponent(owner)}/${encodeURIComponent(repo)}`;
}

async function ghJson(path: string): Promise<unknown | null> {
  const res = await fetch(`https://api.github.com${path}`, {
    headers: ghHeaders(),
    signal: AbortSignal.timeout(12_000),
  });
  if (res.status === 404) {
    await res.body?.cancel();
    return null;
  }
  if (!res.ok) {
    await res.body?.cancel();
    throw new Error(`GitHub ${path} HTTP ${res.status}`);
  }
  return res.json() as Promise<unknown>;
}

function asString(value: unknown): string | null {
  return typeof value === "string" && value.length > 0 ? value : null;
}

function asInt(value: unknown): number {
  return typeof value === "number" && Number.isFinite(value) ? Math.max(0, Math.trunc(value)) : 0;
}

function asTopics(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value.filter((item): item is string => typeof item === "string");
}

async function readmeText(repo: string): Promise<string | null> {
  const body = await ghJson(`/repos/${repo}/readme`);
  if (!body || typeof body !== "object" || !("content" in body)) return null;
  const content = (body as { content?: unknown }).content;
  if (typeof content !== "string") return null;
  return Buffer.from(content.replace(/\s/g, ""), "base64").toString("utf8").slice(0, README_MAX_CHARS);
}

async function commitsSince90d(repo: string): Promise<number> {
  const since = new Date(Date.now() - 90 * 86_400_000).toISOString();
  const body = await ghJson(`/repos/${repo}/commits?since=${encodeURIComponent(since)}&per_page=100`);
  return Array.isArray(body) ? body.length : 0;
}

async function factsForProject(project: Project): Promise<Facts> {
  const unpushed = project.source === "unpushed" || !project.repoFullName;
  if (unpushed) {
    const readme = [project.title, project.description ?? ""].filter((part) => part.trim().length > 0).join("\n\n");
    return RepoFacts.parse({
      repoFullName: project.repoFullName ?? project.title,
      title: project.title,
      description: project.description,
      readme: readme.slice(0, README_MAX_CHARS),
      language: project.language,
      topics: project.topics,
      stars: project.stars,
      openIssues: project.openIssues,
      pushedAt: project.ghPushedAt ? project.ghPushedAt.toISOString() : null,
      createdAt: project.ghCreatedAt ? project.ghCreatedAt.toISOString() : null,
      commits90d: project.commits90d,
      homepageUrl: project.homepageUrl,
    });
  }

  const repo = repoPath(project.repoFullName ?? "");
  if (!repo) throw new Error(`Bad repo name ${project.repoFullName}`);
  const [meta, readme, commits90d] = await Promise.all([
    ghJson(`/repos/${repo}`),
    readmeText(repo).catch(() => null),
    commitsSince90d(repo).catch(() => 0),
  ]);
  const row = meta && typeof meta === "object" ? (meta as Record<string, unknown>) : {};
  return RepoFacts.parse({
    repoFullName: asString(row.full_name) ?? project.repoFullName,
    title: asString(row.name) ?? project.title,
    description: asString(row.description) ?? project.description,
    readme,
    language: asString(row.language) ?? project.language,
    topics: asTopics(row.topics).length > 0 ? asTopics(row.topics) : project.topics,
    stars: typeof row.stargazers_count === "number" ? asInt(row.stargazers_count) : project.stars,
    openIssues: typeof row.open_issues_count === "number" ? asInt(row.open_issues_count) : project.openIssues,
    pushedAt: asString(row.pushed_at) ?? (project.ghPushedAt ? project.ghPushedAt.toISOString() : null),
    createdAt: asString(row.created_at) ?? (project.ghCreatedAt ? project.ghCreatedAt.toISOString() : null),
    commits90d,
    homepageUrl: asString(row.homepage) ?? project.homepageUrl,
  });
}

async function runDeepReview(projectId: string): Promise<void> {
  const rows = await db.select().from(projects).where(eq(projects.id, projectId)).limit(1);
  const project = rows[0];
  if (!project || isDeepReview(project.review)) return;

  const facts = await factsForProject(project);
  const result = await reviewDeep(facts);
  if (result.source !== "openai") {
    console.error(`deep review ${projectId} skipped (${result.source})`);
    return;
  }
  const parsed = ReviewerOutput.safeParse(result.review);
  if (!parsed.success) {
    console.error(`deep review ${projectId} failed schema`);
    return;
  }
  const review = parsed.data;
  await db
    .update(projects)
    .set({
      review: { ...review, deep: true },
      reviewSource: "openai",
      purpose: review.purpose,
      oneLiner: review.oneLiner,
      stage: review.stage,
      percentBuilt: review.percentBuilt,
      tags: review.tags,
      stack: review.stack,
    })
    .where(eq(projects.id, projectId));
  console.log(`deep review stored for ${projectId}`);
}

/** Fire-and-forget. Never throws; one run per project at a time. */
export function startDeepReview(projectId: string): void {
  if (inFlight.has(projectId)) return;
  inFlight.add(projectId);
  void runDeepReview(projectId)
    .catch((err: unknown) => {
      console.error(`deep review failed ${projectId}:`, err instanceof Error ? err.message : err);
    })
    .finally(() => {
      inFlight.delete(projectId);
    });
}
