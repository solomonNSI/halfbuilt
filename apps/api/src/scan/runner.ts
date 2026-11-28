import PQueue from "p-queue";
import {
  and,
  db,
  desc,
  eq,
  inArray,
  projects,
  scanJobs,
  users,
  type Project,
  type ScanJob,
} from "@halfbuilt/db";
import { PLAN_PERKS, type ScanStatus } from "@halfbuilt/shared";
import { fetchRepoFacts, listOwnedRepos, type RepoSnapshot } from "../github/client";
import { reviewAndLinkUser } from "../graph/pipeline";
import { recordEvent } from "../lib/events";

const SCAN_CONCURRENCY = 4;
const scanQueue = new PQueue({ concurrency: SCAN_CONCURRENCY });
const queuedIds = new Set<string>();
let started = false;

export function toScanStatus(job: ScanJob): ScanStatus {
  return {
    jobId: job.id,
    status: job.status,
    progress: Math.max(0, Math.min(100, Math.round(job.progress))),
    total: job.total,
    processed: job.processed,
    message: job.message,
    error: job.error,
  };
}

export async function readScanJob(jobId: string): Promise<ScanJob | null> {
  const rows = await db.select().from(scanJobs).where(eq(scanJobs.id, jobId)).limit(1);
  return rows[0] ?? null;
}

export async function latestScanJob(userId: string): Promise<ScanJob | null> {
  const rows = await db
    .select()
    .from(scanJobs)
    .where(eq(scanJobs.userId, userId))
    .orderBy(desc(scanJobs.createdAt))
    .limit(1);
  return rows[0] ?? null;
}

async function findActiveScan(userId: string): Promise<ScanJob | null> {
  const rows = await db
    .select()
    .from(scanJobs)
    .where(and(eq(scanJobs.userId, userId), inArray(scanJobs.status, ["queued", "running"])))
    .orderBy(desc(scanJobs.createdAt))
    .limit(1);
  return rows[0] ?? null;
}

async function insertQueuedScan(userId: string): Promise<ScanJob> {
  const rows = await db
    .insert(scanJobs)
    .values({ userId, status: "queued", progress: 0, total: 0, processed: 0, message: "Queued" })
    .returning();
  const job = rows[0];
  if (!job) throw new Error("Failed to create scan job");
  return job;
}

function ensureEnqueued(jobId: string): void {
  if (queuedIds.has(jobId)) return;
  queuedIds.add(jobId);
  void scanQueue
    .add(() => runScanJob(jobId))
    .catch((err: unknown) => {
      console.error(`scan ${jobId} crashed`, err instanceof Error ? err.message : err);
    })
    .finally(() => {
      queuedIds.delete(jobId);
    });
}

/**
 * Reuse a queued/running job, or create one.
 * `firstJoin` is true only when this call created the user's first scan job.
 */
export async function beginScan(userId: string): Promise<{ job: ScanJob; firstJoin: boolean }> {
  const active = await findActiveScan(userId);
  if (active) {
    ensureEnqueued(active.id);
    return { job: active, firstJoin: false };
  }
  const prior = await db.select({ id: scanJobs.id }).from(scanJobs).where(eq(scanJobs.userId, userId)).limit(1);
  const job = await insertQueuedScan(userId);
  ensureEnqueued(job.id);
  return { job, firstJoin: !prior[0] };
}

/** OAuth: enqueue only when the user has never had a scan job. */
export async function enqueueFirstScan(userId: string): Promise<void> {
  const existing = await db.select({ id: scanJobs.id }).from(scanJobs).where(eq(scanJobs.userId, userId)).limit(1);
  if (existing[0]) return;
  const job = await insertQueuedScan(userId);
  ensureEnqueued(job.id);
}

function clampProgress(n: number): number {
  return Math.max(0, Math.min(100, Math.round(n)));
}

async function updateJob(
  jobId: string,
  patch: {
    status?: ScanJob["status"];
    progress?: number;
    total?: number;
    processed?: number;
    message?: string | null;
    error?: string | null;
    startedAt?: Date | null;
    finishedAt?: Date | null;
  },
): Promise<void> {
  await db.update(scanJobs).set(patch).where(eq(scanJobs.id, jobId));
}

function shortError(err: unknown): string {
  const message = err instanceof Error && err.message ? err.message : "Scan failed";
  return message.replace(/\s+/g, " ").slice(0, 240);
}

function parseTimestamp(value: string | null): Date | null {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

function sameTime(a: Date | null, b: Date | null): boolean {
  if (a === null || b === null) return a === b;
  return Math.abs(a.getTime() - b.getTime()) < 2000;
}

function needsReview(existing: Project, readmeSha: string | null, pushedAt: Date | null): boolean {
  if (existing.scanStatus !== "reviewed" && existing.scanStatus !== "skipped") return true;
  if (existing.readmeSha !== readmeSha) return true;
  return !sameTime(existing.ghPushedAt, pushedAt);
}

async function findRepo(userId: string, fullName: string): Promise<Project | undefined> {
  const rows = await db
    .select()
    .from(projects)
    .where(and(eq(projects.userId, userId), eq(projects.repoFullName, fullName)))
    .limit(1);
  return rows[0];
}

function isUniqueViolation(err: unknown): boolean {
  const seen = new Set<unknown>();
  let current: unknown = err;
  while (current && typeof current === "object" && !seen.has(current)) {
    seen.add(current);
    if ("code" in current && (current as { code?: unknown }).code === "23505") return true;
    current = "cause" in current ? (current as { cause?: unknown }).cause : undefined;
  }
  return false;
}

async function writeRepo(userId: string, snap: RepoSnapshot, existing: Project | undefined): Promise<void> {
  const pushedAt = parseTimestamp(snap.pushedAt);
  const createdAt = parseTimestamp(snap.createdAt);
  const facts = {
    repoId: snap.id,
    title: snap.name,
    description: snap.description,
    url: snap.htmlUrl,
    homepageUrl: snap.homepageUrl,
    isPrivate: snap.isPrivate,
    language: snap.language,
    topics: snap.topics,
    stars: snap.stars,
    openIssues: snap.openIssues,
    commits90d: snap.commits90d,
    ghPushedAt: pushedAt,
    ghCreatedAt: createdAt,
    readmeSha: snap.readmeSha,
  };
  if (!existing) {
    await db.insert(projects).values({
      userId,
      source: "github",
      repoFullName: snap.fullName,
      ...facts,
      readmeText: snap.readmeText,
      scanStatus: "pending",
    });
    return;
  }
  const review = needsReview(existing, snap.readmeSha, pushedAt);
  await db
    .update(projects)
    .set(review ? { ...facts, readmeText: snap.readmeText, scanStatus: "pending" } : facts)
    .where(eq(projects.id, existing.id));
}

async function upsertScannedRepo(userId: string, snap: RepoSnapshot): Promise<void> {
  const existing = await findRepo(userId, snap.fullName);
  if (existing) {
    await writeRepo(userId, snap, existing);
    return;
  }
  try {
    await writeRepo(userId, snap, undefined);
  } catch (err) {
    if (!isUniqueViolation(err)) throw err;
    const again = await findRepo(userId, snap.fullName);
    if (!again) throw err;
    await writeRepo(userId, snap, again);
  }
}

async function executeScan(job: ScanJob): Promise<void> {
  const userRows = await db.select().from(users).where(eq(users.id, job.userId)).limit(1);
  const user = userRows[0];
  if (!user) throw new Error("User not found");

  await updateJob(job.id, {
    status: "running",
    startedAt: job.startedAt ?? new Date(),
    progress: 0,
    error: null,
    message: "Reading public READMEs…",
  });

  const repos = await listOwnedRepos(user.githubLogin, PLAN_PERKS[user.plan].repos);
  const total = repos.length;
  await updateJob(job.id, {
    total,
    processed: 0,
    progress: total === 0 ? 30 : 0,
    message: total === 0 ? "No recent public repos" : `Reading ${total} public READMEs…`,
  });

  const snapshots = await fetchRepoFacts(repos, async (done, repoTotal) => {
    await updateJob(job.id, {
      processed: done,
      total: repoTotal,
      progress: repoTotal === 0 ? 30 : clampProgress((done / repoTotal) * 30),
      message: done < repoTotal ? `Reading ${repoTotal} public READMEs…` : "Checking last pushes and metadata…",
    });
  });

  for (const snap of snapshots) await upsertScannedRepo(user.id, snap);

  await updateJob(job.id, {
    progress: 30,
    processed: snapshots.length,
    total: snapshots.length,
    message: "OpenAI Reviewer grading halfbuilts…",
  });

  const reviewed = { processed: snapshots.length, total: snapshots.length };
  await reviewAndLinkUser(user.id, async (p) => {
    if (p.total > 0) {
      reviewed.processed = p.processed;
      reviewed.total = p.total;
    }
    const progress = p.total <= 0 ? 100 : clampProgress(30 + (Math.min(p.processed, p.total) / p.total) * 70);
    await updateJob(job.id, {
      progress,
      ...(p.total > 0 ? { processed: p.processed, total: p.total } : {}),
      message: p.total > 0 && p.processed < p.total ? `OpenAI Reviewer grading halfbuilts… ${p.processed}/${p.total}` : "Matching your twins…",
    });
  });

  await updateJob(job.id, {
    status: "done",
    progress: 100,
    processed: reviewed.processed,
    total: reviewed.total,
    message: "Grading complete.",
    error: null,
    finishedAt: new Date(),
  });
  await recordEvent("scan_done", user.id);
}

async function markFailed(jobId: string, message: string): Promise<void> {
  await updateJob(jobId, {
    status: "failed",
    error: message,
    message: "Scan failed",
    finishedAt: new Date(),
  });
}

async function runScanJob(jobId: string): Promise<void> {
  const job = await readScanJob(jobId);
  if (!job || job.status === "done" || job.status === "failed") return;
  try {
    await executeScan(job);
  } catch (err) {
    console.error(`scan ${jobId} failed`, err instanceof Error ? err.message : err);
    try {
      await markFailed(jobId, shortError(err));
    } catch (markErr) {
      console.error(`scan ${jobId} could not be marked failed`, markErr instanceof Error ? markErr.message : markErr);
    }
  }
}

async function recoverQueuedScans(): Promise<void> {
  try {
    const rows = await db
      .select({ id: scanJobs.id })
      .from(scanJobs)
      .where(inArray(scanJobs.status, ["queued", "running"]));
    for (const row of rows) ensureEnqueued(row.id);
  } catch (err) {
    console.error("scan recovery failed", err instanceof Error ? err.message : err);
  }
}

/** In-process queue (no Redis). Idempotent; called when this module loads with the API. */
export function startScanRunner(): void {
  if (started) return;
  started = true;
  void recoverQueuedScans();
}

startScanRunner();
