import { reviewAndLinkUser, relinkAll } from "../apps/api/src/graph/pipeline";
import { and, closeDb, db, desc, edges, eq, inArray, projects, sql, users } from "@halfbuilt/db";
import { README_MAX_CHARS, SEED_GITHUB_LOGIN, SEED_REPO_COUNT } from "@halfbuilt/shared";

/**
 * Idempotent seed of real public GitHub repos. No invented projects.
 *
 *   pnpm seed
 *   pnpm seed -- --repos repo-a,repo-b,...
 *   pnpm seed -- --demo-users login1,login2
 */

const GITHUB_LOGIN = /^[A-Za-z0-9](?:[A-Za-z0-9-]{0,37}[A-Za-z0-9])?$/;
const README_POOL = 40;
const SEED_CANDIDATE_COUNT = 12;
const BOILERPLATE = [
  /bootstrapped with [`']create-next-app[`']/i,
  /bootstrapped with \[Create React App]/i,
  /This README would normally document whatever steps are necessary/i,
];

type GhUser = {
  id: number;
  login: string;
  name: string | null;
  avatar_url: string | null;
  bio: string | null;
};

type GhRepo = {
  id: number;
  name: string;
  full_name: string;
  private: boolean;
  fork: boolean;
  description: string | null;
  html_url: string;
  homepage: string | null;
  language: string | null;
  topics?: string[];
  stargazers_count: number;
  open_issues_count: number;
  pushed_at: string | null;
  created_at: string | null;
  size: number;
};

type ReadmeTier = "rich" | "ok" | "thin";

type ChosenRepo = {
  id: number;
  fullName: string;
  name: string;
  description: string | null;
  url: string;
  homepage: string | null;
  language: string | null;
  topics: string[];
  stars: number;
  openIssues: number;
  pushedAt: string | null;
  createdAt: string | null;
  readmeSha: string;
  readmeText: string;
};

async function main(): Promise<void> {
  const token = process.env.GITHUB_TOKEN;
  if (!token) throw new Error("GITHUB_TOKEN is not set");
  if (!process.env.DATABASE_URL) throw new Error("DATABASE_URL is not set");

  const seedRepos = parseReposArg();
  const demos = parseDemoUsers().filter((login) => login.toLowerCase() !== SEED_GITHUB_LOGIN.toLowerCase());
  const seedNote = seedRepos ? ` repos=${seedRepos.join(",")}` : ` up to ${SEED_CANDIDATE_COUNT} candidates`;
  console.log(
    `seeding ${SEED_GITHUB_LOGIN} (seed${seedNote})${demos.length > 0 ? ` + demo users: ${demos.join(", ")}` : ""}`,
  );

  const userIds: string[] = [];
  const importedLogins: string[] = [];
  const skippedLogins: Array<{ login: string; reason: string }> = [];

  userIds.push(await importUser(SEED_GITHUB_LOGIN, token, true, seedRepos));
  importedLogins.push(SEED_GITHUB_LOGIN);

  for (const login of demos) {
    try {
      userIds.push(await importUser(login, token, false));
      importedLogins.push(login);
    } catch (err: unknown) {
      const reason = err instanceof Error ? err.message : String(err);
      console.log(`skip ${login}: ${reason}`);
      skippedLogins.push({ login, reason });
    }
  }

  console.log("relinking twins");
  await relinkAll();
  await printSummary(userIds);
  printImportSummary(importedLogins, skippedLogins);
}

function printImportSummary(imported: string[], skipped: Array<{ login: string; reason: string }>): void {
  console.log("\nimport summary:");
  console.log(`  imported (${imported.length}): ${imported.length > 0 ? imported.join(", ") : "—"}`);
  if (skipped.length === 0) {
    console.log("  skipped (0)");
    return;
  }
  console.log(`  skipped (${skipped.length}):`);
  for (const { login, reason } of skipped) {
    console.log(`    ${login}: ${reason}`);
  }
}

async function importUser(
  login: string,
  token: string,
  isSeed: boolean,
  seedRepoNames: string[] | null = null,
): Promise<string> {
  assertLogin(login);
  console.log(`\nimporting ${login}${isSeed ? " (seed)" : ""}`);
  const profile = await fetchUser(login, token);
  const userId = await upsertUser(profile, isSeed);

  const chosen =
    isSeed && seedRepoNames
      ? await pickReposByNames(profile.login, seedRepoNames, token)
      : await pickHalfbuiltRepos(
          profile.login,
          token,
          isSeed ? SEED_CANDIDATE_COUNT : SEED_REPO_COUNT,
        );
  if (chosen.length === 0) {
    throw new Error(`No public non-fork repos with a real README for ${profile.login}`);
  }
  console.log(`  ${chosen.length} repos queued for review`);

  const queuedFullNames = chosen.map((repo) => repo.fullName);
  for (const repo of chosen) {
    const commits90d = await countCommits(repo.fullName, token);
    await upsertProject(userId, repo, commits90d);
    console.log(`  queued ${repo.fullName} (commits90d=${commits90d}, readme=${repo.readmeText.length} chars)`);
  }

  await reviewAndLinkUser(userId, (progress) => {
    console.log(`  [${progress.processed}/${progress.total}] ${progress.message}`);
  });

  if (isSeed) {
    await selectSeedProjects(userId, queuedFullNames);
  }

  return userId;
}

async function selectSeedProjects(userId: string, candidateFullNames: string[]): Promise<void> {
  await db.update(projects).set({ selected: false }).where(eq(projects.userId, userId));

  const reviewed = await db
    .select({
      id: projects.id,
      repoFullName: projects.repoFullName,
      score: projects.halfbuiltScore,
      scanStatus: projects.scanStatus,
    })
    .from(projects)
    .where(
      and(
        eq(projects.userId, userId),
        eq(projects.scanStatus, "reviewed"),
        inArray(projects.repoFullName, candidateFullNames),
      ),
    );

  reviewed.sort((a, b) => (b.score ?? -1) - (a.score ?? -1) || a.id.localeCompare(b.id));
  const picked = reviewed.slice(0, SEED_REPO_COUNT);

  if (picked.length === 0) {
    console.warn("  warning: no seed repos passed review (all skipped or failed)");
  } else if (picked.length < SEED_REPO_COUNT) {
    console.warn(
      `  warning: only ${picked.length}/${SEED_REPO_COUNT} seed repos passed review (skipped repos are not selected)`,
    );
  }

  const skippedInBatch = await db
    .select({ repoFullName: projects.repoFullName, scanStatus: projects.scanStatus })
    .from(projects)
    .where(and(eq(projects.userId, userId), inArray(projects.repoFullName, candidateFullNames)));
  for (const row of skippedInBatch) {
    if (row.scanStatus === "skipped") {
      console.log(`  skipped (not selected): ${row.repoFullName}`);
    }
  }

  if (picked.length > 0) {
    await db
      .update(projects)
      .set({ selected: true })
      .where(inArray(projects.id, picked.map((row) => row.id)));
  }

  console.log(`  selected seed repos (${picked.length}/${SEED_REPO_COUNT}):`);
  for (const row of picked) {
    console.log(`    ${row.repoFullName}  score=${row.score ?? "-"}`);
  }
}

function parseDemoUsers(): string[] {
  const args = process.argv.slice(2);
  const values: string[] = [];
  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (!arg) continue;
    if (arg === "--demo-users") {
      const next = args[i + 1];
      if (next && !next.startsWith("--")) values.push(next);
      i += 1;
      continue;
    }
    if (arg.startsWith("--demo-users=")) values.push(arg.slice("--demo-users=".length));
  }

  const logins = values
    .flatMap((value) => value.split(","))
    .map((login) => login.trim())
    .filter((login) => login.length > 0);
  const seen = new Set<string>();
  const unique: string[] = [];
  for (const login of logins) {
    assertLogin(login);
    const key = login.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    unique.push(login);
  }
  return unique;
}

function parseReposArg(): string[] | null {
  const args = process.argv.slice(2);
  const values: string[] = [];
  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (!arg) continue;
    if (arg === "--repos") {
      const next = args[i + 1];
      if (next && !next.startsWith("--")) values.push(next);
      i += 1;
      continue;
    }
    if (arg.startsWith("--repos=")) values.push(arg.slice("--repos=".length));
  }
  if (values.length === 0) return null;

  const names = values
    .flatMap((value) => value.split(","))
    .map((name) => name.trim())
    .filter((name) => name.length > 0);
  if (names.length === 0) throw new Error("--repos requires at least one repo name");

  const seen = new Set<string>();
  const unique: string[] = [];
  for (const name of names) {
    if (!/^[A-Za-z0-9._-]+$/.test(name)) throw new Error(`Not a GitHub repo name: ${name}`);
    const key = name.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    unique.push(name);
  }
  return unique;
}

function assertLogin(login: string): void {
  if (!GITHUB_LOGIN.test(login)) throw new Error(`Not a GitHub login: ${login}`);
}

async function fetchUser(login: string, token: string): Promise<GhUser> {
  const res = await ghFetch(`/users/${encodeURIComponent(login)}`, token);
  if (res.status === 404) throw new Error(`GitHub user not found: ${login}`);
  if (!res.ok) throw new Error(`GitHub ${res.status} for user ${login}`);
  const body = (await res.json()) as GhUser;
  if (!body.login || typeof body.id !== "number") throw new Error(`Unexpected GitHub profile for ${login}`);
  return body;
}

async function listPublicRepos(login: string, token: string): Promise<GhRepo[]> {
  const repos: GhRepo[] = [];
  for (let page = 1; page <= 3; page++) {
    const res = await ghFetch(
      `/users/${encodeURIComponent(login)}/repos?per_page=100&page=${page}&type=owner&sort=pushed`,
      token,
    );
    if (!res.ok) throw new Error(`GitHub ${res.status} listing repos for ${login}`);
    const batch = (await res.json()) as GhRepo[];
    if (!Array.isArray(batch)) throw new Error(`Unexpected repo list for ${login}`);
    repos.push(...batch);
    if (batch.length < 100) break;
  }

  return repos.filter((repo) => {
    if (repo.private || repo.fork || !repo.full_name || repo.size <= 0) return false;
    const name = repo.name.toLowerCase();
    if (name === login.toLowerCase() || name === ".github") return false;
    return true;
  });
}

async function pickReposByNames(login: string, names: string[], token: string): Promise<ChosenRepo[]> {
  const chosen: ChosenRepo[] = [];
  for (const name of names) {
    const repo = await fetchOwnedRepo(login, name, token);
    const readme = await fetchReadme(repo.full_name, token);
    if (!readme) throw new Error(`No README for ${repo.full_name}`);
    chosen.push(toChosen(repo, readme.sha, readme.text.slice(0, README_MAX_CHARS)));
  }
  return chosen;
}

async function fetchOwnedRepo(login: string, name: string, token: string): Promise<GhRepo> {
  const res = await ghFetch(`/repos/${encodeURIComponent(login)}/${encodeURIComponent(name)}`, token);
  if (res.status === 404) throw new Error(`GitHub repo not found: ${login}/${name}`);
  if (!res.ok) throw new Error(`GitHub ${res.status} for repo ${login}/${name}`);
  const repo = (await res.json()) as GhRepo & { owner?: { login?: string } };
  if (repo.private) throw new Error(`Repo is private: ${login}/${name}`);
  if (repo.fork) throw new Error(`Repo is a fork: ${login}/${name}`);
  const ownerLogin = repo.owner?.login;
  if (!ownerLogin || ownerLogin.toLowerCase() !== login.toLowerCase()) {
    throw new Error(`Repo is not owned by ${login}: ${login}/${name}`);
  }
  if (!repo.full_name || repo.size <= 0) throw new Error(`Repo has no content: ${login}/${name}`);
  return repo;
}

async function pickHalfbuiltRepos(login: string, token: string, count: number): Promise<ChosenRepo[]> {
  const repos = await listPublicRepos(login, token);
  const pool = [...repos].sort((a, b) => preRank(b) - preRank(a)).slice(0, README_POOL);
  console.log(`  inspecting READMEs for ${pool.length} of ${repos.length} public repos`);

  const found: Array<{ repo: GhRepo; sha: string; text: string; rank: number }> = [];
  for (let offset = 0; offset < pool.length; offset += 4) {
    const batch = pool.slice(offset, offset + 4);
    const readmes = await Promise.all(batch.map((repo) => fetchReadme(repo.full_name, token)));
    for (let i = 0; i < batch.length; i++) {
      const repo = batch[i];
      const readme = readmes[i];
      if (!repo || !readme) continue;
      const tier = readmeTier(readme.text);
      if (tier === "thin") continue;
      found.push({
        repo,
        sha: readme.sha,
        text: readme.text.slice(0, README_MAX_CHARS),
        rank: finalRank(repo, readme.text, tier),
      });
    }
  }

  found.sort((a, b) => b.rank - a.rank);
  return found.slice(0, count).map((item) => toChosen(item.repo, item.sha, item.text));
}

function toChosen(repo: GhRepo, readmeSha: string, readmeText: string): ChosenRepo {
  return {
    id: repo.id,
    fullName: repo.full_name,
    name: repo.name,
    description: emptyToNull(repo.description),
    url: repo.html_url,
    homepage: emptyToNull(repo.homepage),
    language: repo.language,
    topics: Array.isArray(repo.topics) ? repo.topics.filter((topic) => typeof topic === "string") : [],
    stars: repo.stargazers_count ?? 0,
    openIssues: repo.open_issues_count ?? 0,
    pushedAt: repo.pushed_at,
    createdAt: repo.created_at,
    readmeSha,
    readmeText,
  };
}

function preRank(repo: GhRepo): number {
  const age = Math.min(daysSince(repo.pushed_at), 1600);
  const described = repo.description && repo.description.trim().length >= 20 ? 450 : 0;
  return age + described;
}

function finalRank(repo: GhRepo, text: string, tier: Exclude<ReadmeTier, "thin">): number {
  const age = Math.min(daysSince(repo.pushed_at), 1600);
  const substance = Math.min(readmeSubstance(text), 5000) / 10;
  return age + substance + (tier === "rich" ? 200 : 0);
}

function readmeTier(text: string): ReadmeTier {
  const substance = readmeSubstance(text);
  const boiler = BOILERPLATE.some((pattern) => pattern.test(text));
  if (substance < 80 || (boiler && substance < 1200) || looksLikeLicenseOnly(text)) return "thin";
  if (substance >= 400 && !boiler) return "rich";
  if (substance >= 200) return "ok";
  return "thin";
}

function looksLikeLicenseOnly(text: string): boolean {
  if (!/permission is hereby granted/i.test(text)) return false;
  return !/^##\s+(install|usage|getting started|why|features)/im.test(text);
}

function readmeSubstance(text: string): number {
  const withoutImages = text.replace(/!\[[^\]]*]\([^)]*\)/g, "");
  const withoutLinks = withoutImages.replace(/\[[^\]]*]\([^)]*\)/g, " ");
  return withoutLinks.replace(/\s+/g, " ").trim().length;
}

function daysSince(iso: string | null): number {
  if (!iso) return 0;
  const timestamp = Date.parse(iso);
  if (Number.isNaN(timestamp)) return 0;
  return Math.max(0, (Date.now() - timestamp) / 86_400_000);
}

async function fetchReadme(fullName: string, token: string): Promise<{ sha: string; text: string } | null> {
  const res = await ghFetch(`/repos/${repoPath(fullName)}/readme`, token);
  if (res.status === 404) return null;
  if (!res.ok) return null;
  const body = (await res.json()) as { sha?: string; content?: string };
  if (!body.sha || !body.content) return null;
  const text = Buffer.from(body.content.replace(/\n/g, ""), "base64").toString("utf8");
  if (!text.trim()) return null;
  return { sha: body.sha, text };
}

async function countCommits(fullName: string, token: string): Promise<number> {
  const since = new Date(Date.now() - 90 * 86_400_000).toISOString();
  let total = 0;
  for (let page = 1; page <= 2; page++) {
    const res = await ghFetch(
      `/repos/${repoPath(fullName)}/commits?since=${encodeURIComponent(since)}&per_page=100&page=${page}`,
      token,
    );
    if (res.status === 409 || res.status === 404) return total;
    if (!res.ok) return total;
    const body = (await res.json()) as unknown[];
    if (!Array.isArray(body)) return total;
    total += body.length;
    if (body.length < 100) break;
  }
  return total;
}

async function upsertUser(profile: GhUser, isSeed: boolean): Promise<string> {
  const patch = {
    githubLogin: profile.login,
    githubId: profile.id,
    name: profile.name,
    avatarUrl: profile.avatar_url,
    bio: profile.bio,
    lastSeenAt: new Date(),
  };

  const [byLogin] = await db
    .select()
    .from(users)
    .where(sql`lower(${users.githubLogin}) = ${profile.login.toLowerCase()}`)
    .limit(1);
  if (byLogin) {
    await db
      .update(users)
      .set({ ...patch, isSeed: byLogin.isSeed || isSeed })
      .where(eq(users.id, byLogin.id));
    return byLogin.id;
  }

  const [byGithubId] = await db.select().from(users).where(eq(users.githubId, profile.id)).limit(1);
  if (byGithubId) {
    await db
      .update(users)
      .set({ ...patch, isSeed: byGithubId.isSeed || isSeed })
      .where(eq(users.id, byGithubId.id));
    return byGithubId.id;
  }

  const [inserted] = await db
    .insert(users)
    .values({ ...patch, isSeed })
    .returning({ id: users.id });
  if (!inserted) throw new Error(`Failed to insert user ${profile.login}`);
  return inserted.id;
}

async function upsertProject(userId: string, repo: ChosenRepo, commits90d: number): Promise<void> {
  const facts = {
    repoId: repo.id,
    title: repo.name,
    description: repo.description,
    url: repo.url,
    homepageUrl: repo.homepage,
    isPrivate: false,
    language: repo.language,
    topics: repo.topics,
    stars: repo.stars,
    openIssues: repo.openIssues,
    commits90d,
    ghPushedAt: parseDate(repo.pushedAt),
    ghCreatedAt: parseDate(repo.createdAt),
    readmeSha: repo.readmeSha,
    readmeText: repo.readmeText,
    scanStatus: "pending" as const,
    updatedAt: new Date(),
  };

  await db
    .insert(projects)
    .values({
      userId,
      source: "github",
      repoFullName: repo.fullName,
      ...facts,
    })
    .onConflictDoUpdate({
      target: [projects.userId, projects.repoFullName],
      set: facts,
    });
}

async function printSummary(userIds: string[]): Promise<void> {
  const rows = await db
    .select({
      login: users.githubLogin,
      isSeed: users.isSeed,
      title: projects.title,
      repo: projects.repoFullName,
      status: projects.scanStatus,
      selected: projects.selected,
      score: projects.halfbuiltScore,
      stage: projects.stage,
      oneLiner: projects.oneLiner,
    })
    .from(projects)
    .innerJoin(users, eq(users.id, projects.userId))
    .where(inArray(projects.userId, userIds));

  rows.sort((a, b) => {
    const byLogin = a.login.localeCompare(b.login);
    if (byLogin !== 0) return byLogin;
    if (a.selected !== b.selected) return a.selected ? -1 : 1;
    return (b.score ?? -1) - (a.score ?? -1);
  });

  console.log("\nseeded projects:");
  for (const row of rows) {
    const who = row.isSeed ? "seed" : "real";
    console.log(
      `  [${who}] ${row.login} ${row.repo ?? row.title} status=${row.status} selected=${row.selected} score=${row.score ?? "-"} stage=${row.stage ?? "-"} ${row.oneLiner ?? ""}`,
    );
  }

  const sample = await db
    .select({ label: edges.label, score: edges.score })
    .from(edges)
    .orderBy(desc(edges.score))
    .limit(8);
  const [countRow] = await db.select({ n: sql<number>`count(*)::int` }).from(edges);
  console.log(`\ntwin edges: ${asInt(countRow?.n)}`);
  for (const edge of sample) console.log(`  ${edge.score.toFixed(2)}  ${edge.label}`);
}

async function ghFetch(path: string, token: string): Promise<Response> {
  const headers = {
    Authorization: `Bearer ${token}`,
    Accept: "application/vnd.github+json",
    "X-GitHub-Api-Version": "2022-11-28",
    "User-Agent": "halfbuilt-seed",
  };
  const url = `https://api.github.com${path}`;
  let res = await fetch(url, { headers, signal: AbortSignal.timeout(20_000) });
  if (res.status === 403 || res.status === 429) {
    const retryAfter = Number(res.headers.get("retry-after") ?? "2");
    const waitMs = Math.min(Number.isFinite(retryAfter) ? retryAfter : 2, 15) * 1000;
    await new Promise((resolve) => setTimeout(resolve, waitMs));
    res = await fetch(url, { headers, signal: AbortSignal.timeout(20_000) });
  }
  if (res.status === 401) throw new Error("GitHub rejected GITHUB_TOKEN");
  return res;
}

function repoPath(fullName: string): string {
  return fullName.split("/").map((part) => encodeURIComponent(part)).join("/");
}

function emptyToNull(value: string | null | undefined): string | null {
  if (!value) return null;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

function parseDate(value: string | null): Date | null {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

function asInt(value: unknown): number {
  const n = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(n)) return 0;
  return Math.trunc(n);
}

main()
  .catch((err: unknown) => {
    console.error(err instanceof Error ? (err.stack ?? err.message) : err);
    process.exitCode = 1;
  })
  .finally(() => closeDb());
