import PQueue from "p-queue";
import { MAX_REPOS_PER_USER, README_MAX_CHARS } from "@halfbuilt/shared";
import { env } from "../env";
import { HttpError } from "../lib/http";

const API = "https://api.github.com";
const API_VERSION = "2022-11-28";
const REPO_FETCH_CONCURRENCY = 6;
const MAX_REPO_PAGES = 5;
const THREE_YEARS_MS = 3 * 365.25 * 24 * 60 * 60 * 1000;
const NINETY_DAYS_MS = 90 * 24 * 60 * 60 * 1000;

export type GhUser = {
  login: string;
  githubId: number;
  name: string | null;
  avatarUrl: string | null;
  bio: string | null;
};

export type OwnedRepo = {
  id: number;
  name: string;
  fullName: string;
  description: string | null;
  htmlUrl: string;
  homepageUrl: string | null;
  isPrivate: boolean;
  language: string | null;
  topics: string[];
  stars: number;
  openIssues: number;
  pushedAt: string | null;
  createdAt: string | null;
};

export type ReadmeFile = { sha: string; text: string };

export type RepoSnapshot = OwnedRepo & {
  readmeSha: string | null;
  readmeText: string | null;
  commits90d: number;
};

function ghHeaders(): Headers {
  return new Headers({
    Accept: "application/vnd.github+json",
    Authorization: `Bearer ${env.GITHUB_TOKEN}`,
    "X-GitHub-Api-Version": API_VERSION,
    "User-Agent": "halfbuilt",
  });
}

async function ghFetch(path: string): Promise<Response> {
  try {
    return await fetch(`${API}${path}`, { headers: ghHeaders(), signal: AbortSignal.timeout(20_000) });
  } catch (err) {
    const timedOut = err instanceof Error && (err.name === "TimeoutError" || err.name === "AbortError");
    throw new HttpError(502, "INTERNAL", timedOut ? "GitHub request timed out" : "GitHub request failed");
  }
}

async function githubHttpError(res: Response): Promise<HttpError> {
  let detail = "";
  try {
    const body = (await res.json()) as { message?: unknown };
    if (typeof body.message === "string") detail = body.message.replace(/\s+/g, " ").slice(0, 140);
  } catch {
    detail = "";
  }
  return new HttpError(502, "INTERNAL", detail ? `GitHub: ${detail}` : `GitHub request failed (${res.status})`);
}

function encodeRepo(fullName: string): string {
  return fullName.split("/").map((part) => encodeURIComponent(part)).join("/");
}

function asString(value: unknown): string | null {
  return typeof value === "string" && value.trim().length > 0 ? value.trim() : null;
}

function asInt(value: unknown): number {
  return typeof value === "number" && Number.isFinite(value) ? Math.max(0, Math.trunc(value)) : 0;
}

function asTopics(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  const topics: string[] = [];
  for (const topic of value) {
    if (typeof topic === "string" && topic.length > 0) topics.push(topic);
  }
  return topics.slice(0, 20);
}

function pushedTime(value: unknown): number | null {
  if (typeof value !== "string") return null;
  const time = Date.parse(value);
  return Number.isNaN(time) ? null : time;
}

export async function getUser(login: string): Promise<GhUser> {
  const res = await ghFetch(`/users/${encodeURIComponent(login)}`);
  if (res.status === 404) {
    await res.body?.cancel();
    throw new HttpError(404, "GITHUB_USER_NOT_FOUND", `No GitHub user named ${login}`);
  }
  if (!res.ok) throw await githubHttpError(res);
  const body = (await res.json()) as Record<string, unknown>;
  if (typeof body.login !== "string" || typeof body.id !== "number") {
    throw new HttpError(502, "INTERNAL", "GitHub user payload was incomplete");
  }
  return {
    login: body.login,
    githubId: body.id,
    name: asString(body.name),
    avatarUrl: asString(body.avatar_url),
    bio: asString(body.bio),
  };
}

/** Owned, non-fork, non-private repos pushed in the last 3 years, most recently pushed first. */
export async function listOwnedRepos(login: string, limit = MAX_REPOS_PER_USER): Promise<OwnedRepo[]> {
  const kept: OwnedRepo[] = [];
  const cutoff = Date.now() - THREE_YEARS_MS;
  for (let page = 1; page <= MAX_REPO_PAGES && kept.length < limit; page++) {
    const params = new URLSearchParams({
      type: "owner",
      sort: "pushed",
      per_page: "100",
      page: String(page),
    });
    const res = await ghFetch(`/users/${encodeURIComponent(login)}/repos?${params.toString()}`);
    if (res.status === 404) {
      await res.body?.cancel();
      throw new HttpError(404, "GITHUB_USER_NOT_FOUND", `No GitHub user named ${login}`);
    }
    if (!res.ok) throw await githubHttpError(res);
    const body: unknown = await res.json();
    if (!Array.isArray(body)) throw new HttpError(502, "INTERNAL", "GitHub repo list was not a list");
    if (body.length === 0) break;

    let reachedOld = false;
    for (const item of body) {
      if (typeof item !== "object" || item === null) continue;
      const repo = item as Record<string, unknown>;
      const pushed = pushedTime(repo.pushed_at);
      if (pushed !== null && pushed < cutoff) {
        reachedOld = true;
        break;
      }
      if (repo.fork === true || repo.private === true) continue;
      if (pushed === null) continue;
      if (typeof repo.id !== "number" || typeof repo.full_name !== "string" || typeof repo.name !== "string") continue;
      kept.push({
        id: repo.id,
        name: repo.name,
        fullName: repo.full_name,
        description: asString(repo.description),
        htmlUrl: asString(repo.html_url) ?? `https://github.com/${repo.full_name}`,
        homepageUrl: asString(repo.homepage),
        isPrivate: false,
        language: asString(repo.language),
        topics: asTopics(repo.topics),
        stars: asInt(repo.stargazers_count),
        openIssues: asInt(repo.open_issues_count),
        pushedAt: typeof repo.pushed_at === "string" ? repo.pushed_at : null,
        createdAt: typeof repo.created_at === "string" ? repo.created_at : null,
      });
      if (kept.length >= limit) break;
    }
    if (reachedOld || body.length < 100) break;
  }
  return kept;
}

export async function getReadme(fullName: string): Promise<ReadmeFile | null> {
  const res = await ghFetch(`/repos/${encodeRepo(fullName)}/readme`);
  if (res.status === 404) {
    await res.body?.cancel();
    return null;
  }
  if (!res.ok) throw await githubHttpError(res);
  const body = (await res.json()) as { content?: unknown; sha?: unknown };
  if (typeof body.content !== "string" || typeof body.sha !== "string") return null;
  const text = Buffer.from(body.content, "base64").toString("utf8").slice(0, README_MAX_CHARS);
  return { sha: body.sha, text };
}

/** Commit count over the last 90 days, capped at 100. Any error returns 0. */
export async function countCommits90d(fullName: string): Promise<number> {
  try {
    const params = new URLSearchParams({
      since: new Date(Date.now() - NINETY_DAYS_MS).toISOString(),
      per_page: "100",
    });
    const res = await ghFetch(`/repos/${encodeRepo(fullName)}/commits?${params.toString()}`);
    if (!res.ok) {
      await res.body?.cancel();
      return 0;
    }
    const body: unknown = await res.json();
    return Array.isArray(body) ? body.length : 0;
  } catch {
    return 0;
  }
}

/** README + 90-day commit count for each repo, ~6 at a time. */
export async function fetchRepoFacts(
  repos: readonly OwnedRepo[],
  onEach?: (done: number, total: number) => Promise<void> | void,
): Promise<RepoSnapshot[]> {
  const total = repos.length;
  const queue = new PQueue({ concurrency: REPO_FETCH_CONCURRENCY });
  const results = new Array<RepoSnapshot | undefined>(total);
  let done = 0;
  await Promise.all(
    repos.map((repo, index) =>
      queue.add(async () => {
        const [readme, commits90d] = await Promise.all([getReadme(repo.fullName), countCommits90d(repo.fullName)]);
        results[index] = {
          ...repo,
          readmeSha: readme?.sha ?? null,
          readmeText: readme?.text ?? null,
          commits90d,
        };
        done += 1;
        await onEach?.(done, total);
      }),
    ),
  );
  const snapshots: RepoSnapshot[] = [];
  for (const row of results) {
    if (!row) throw new Error("Missing repo snapshot");
    snapshots.push(row);
  }
  return snapshots;
}
