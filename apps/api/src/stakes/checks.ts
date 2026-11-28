import type { Project } from "@halfbuilt/db";
import type { ShipChecks } from "@halfbuilt/shared";
import { env } from "../env";

/**
 * Rehearsal switch: `HALFBUILT_DEMO_SKIP_PUSH_CHECK=1` forces `newPush` true and skips GitHub.
 * Read from process.env (not `env.ts` — that file is owned by another agent).
 * Unpushed projects (no repo) already pass this check without the flag.
 */
function skipPushCheck(): boolean {
  return process.env.HALFBUILT_DEMO_SKIP_PUSH_CHECK === "1";
}

const REPO_PUSH_CACHE_TTL_MS = 20_000;
const repoPushCache = new Map<string, { pushedAt: string | null; at: number }>();

async function githubRepoPushedAt(repoFullName: string): Promise<string | null> {
  const hit = repoPushCache.get(repoFullName);
  if (hit && Date.now() - hit.at < REPO_PUSH_CACHE_TTL_MS) return hit.pushedAt;

  const [owner, repo, extra] = repoFullName.split("/");
  if (!owner || !repo || extra) throw new Error("invalid repo name");
  const url = `https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}`;
  const res = await fetch(url, {
    headers: {
      authorization: `Bearer ${env.GITHUB_TOKEN}`,
      accept: "application/vnd.github+json",
      "user-agent": "halfbuilt",
      "x-github-api-version": "2022-11-28",
    },
    signal: AbortSignal.timeout(6_000),
  });
  if (!res.ok) {
    console.error(`github push check ${repoFullName}: HTTP ${res.status}`);
    throw new Error(`HTTP ${res.status}`);
  }
  const body = (await res.json()) as { pushed_at?: string | null };
  const pushedAt = body.pushed_at ?? null;
  repoPushCache.set(repoFullName, { pushedAt, at: Date.now() });
  return pushedAt;
}

/** True when GitHub `pushed_at` is strictly after the stake was paid. */
async function repoPushedAfter(repoFullName: string, paidAt: Date): Promise<boolean> {
  try {
    const pushedAtIso = await githubRepoPushedAt(repoFullName);
    if (!pushedAtIso) return false;
    const pushedAt = new Date(pushedAtIso);
    if (Number.isNaN(pushedAt.getTime())) return false;
    return pushedAt.getTime() > paidAt.getTime();
  } catch (err) {
    console.error(`github push check ${repoFullName}:`, err instanceof Error ? err.message : err);
    return false;
  }
}

export async function livePushSignal(
  project: Project,
  paidAt: Date | null,
): Promise<{ pushDetected: boolean | null; pushedAt: string | null }> {
  if (project.source === "unpushed" || !project.repoFullName) {
    return { pushDetected: null, pushedAt: null };
  }
  if (!paidAt) {
    return { pushDetected: null, pushedAt: null };
  }
  try {
    const pushedAtIso = await githubRepoPushedAt(project.repoFullName);
    if (!pushedAtIso) {
      return { pushDetected: false, pushedAt: null };
    }
    const pushedAt = new Date(pushedAtIso);
    if (Number.isNaN(pushedAt.getTime())) {
      return { pushDetected: false, pushedAt: null };
    }
    return {
      pushDetected: pushedAt.getTime() > paidAt.getTime(),
      pushedAt: pushedAtIso,
    };
  } catch (err) {
    console.error(`live push signal ${project.repoFullName}:`, err instanceof Error ? err.message : err);
    return { pushDetected: null, pushedAt: null };
  }
}

async function hasNewPush(project: Project, paidAt: Date | null): Promise<boolean> {
  if (project.source === "unpushed" || !project.repoFullName) return true;
  if (!paidAt) return false;
  try {
    return await repoPushedAfter(project.repoFullName, paidAt);
  } catch (err) {
    console.error(`github push check ${project.repoFullName}:`, err instanceof Error ? err.message : err);
    return false;
  }
}

/** GET the demo, follow redirects, succeed on any status below 400. 6s timeout. */
async function demoResponds(demoUrl: string): Promise<boolean> {
  try {
    const res = await fetch(demoUrl, {
      method: "GET",
      redirect: "follow",
      signal: AbortSignal.timeout(6_000),
      headers: { "user-agent": "halfbuilt-ship-check" },
    });
    return res.status < 400;
  } catch (err) {
    console.error(`demo url check failed:`, err instanceof Error ? err.message : err);
    return false;
  }
}

export async function evaluateShipChecks(project: Project, paidAt: Date | null, demoUrl: string): Promise<ShipChecks> {
  const newPush = skipPushCheck() ? true : await hasNewPush(project, paidAt);
  const demoUrlOk = await demoResponds(demoUrl);
  return { newPush, demoUrlOk };
}

export function shipCheckMessage(checks: ShipChecks): string {
  const failed: string[] = [];
  if (!checks.newPush) failed.push("no new push since the stake was paid");
  if (!checks.demoUrlOk) failed.push("demo URL did not respond");
  return `Ship check failed: ${failed.join("; ")}.`;
}
