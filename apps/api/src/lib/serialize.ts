import {
  db,
  desc,
  eq,
  inArray,
  projects,
  stakes,
  users,
  type Project,
  type Stake,
  type User,
} from "@halfbuilt/db";
import {
  ProjectReport,
  ReviewerOutput,
  type ProjectSummary,
  type StakeSummary,
  type UserPublic,
} from "@halfbuilt/shared";

const iso = (d: Date | null | undefined) => (d ? d.toISOString() : null);

export function toUserPublic(u: User): UserPublic {
  return {
    id: u.id,
    login: u.githubLogin,
    name: u.name,
    avatarUrl: u.avatarUrl,
    isSeed: u.isSeed,
    verified: u.verifiedAt !== null,
    inRoom: u.joinedAt !== null,
    plan: u.plan,
  };
}

export function toStakeSummary(s: Stake): StakeSummary {
  return {
    id: s.id,
    projectId: s.projectId,
    userId: s.userId,
    amountCents: s.amountCents,
    deadlineDays: s.deadlineDays,
    deadlineAt: s.deadlineAt.toISOString(),
    status: s.status,
    demoUrl: s.demoUrl,
    paidAt: iso(s.paidAt),
    shippedAt: iso(s.shippedAt),
    refundedAt: iso(s.refundedAt),
    createdAt: s.createdAt.toISOString(),
    forfeitToUserId: s.forfeitToUserId,
  };
}

export function toProjectSummary(p: Project, owner: User, activeStake: Stake | null): ProjectSummary {
  return {
    id: p.id,
    userId: p.userId,
    ownerLogin: owner.githubLogin,
    source: p.source,
    repoFullName: p.repoFullName,
    title: p.title,
    url: p.url,
    purpose: p.purpose,
    oneLiner: p.oneLiner,
    stage: p.stage,
    percentBuilt: p.percentBuilt,
    tags: p.tags,
    stack: p.stack,
    pushedAt: iso(p.ghPushedAt),
    stars: p.stars,
    selected: p.selected,
    confession: p.confession,
    whatWorks: p.whatWorks,
    scanStatus: p.scanStatus,
    isSeed: owner.isSeed,
    activeStake: activeStake ? toStakeSummary(activeStake) : null,
  };
}

/** projects.review is ReviewerOutput plus `deep: true` once the stake-time deep review has been stored. */
export function isDeepReview(review: unknown): boolean {
  return typeof review === "object" && review !== null && (review as { deep?: unknown }).deep === true;
}

/** Full Reviewer report from projects.review (null if not reviewed). Gate it on a paid stake before returning. */
export function toProjectReport(p: Project): ProjectReport | null {
  const parsed = ReviewerOutput.safeParse(p.review);
  if (!parsed.success) return null;
  const r = parsed.data;
  return ProjectReport.parse({
    projectId: p.id,
    verdict: r.verdict,
    purpose: r.purpose,
    stage: p.stage ?? r.stage,
    percentBuilt: r.percentBuilt,
    missingToFinish: r.missingToFinish,
    whyItDied: r.whyItDied,
    finishingPlan: r.finishingPlan,
    otherHalf: r.otherHalf,
    lookingFor: r.lookingFor,
    source: p.reviewSource ?? "stub",
    deep: isDeepReview(p.review),
  });
}

const SHOWN_STAKE_STATUSES = new Set<Stake["status"]>(["active", "shipped", "refunded"]);

/** Load ProjectSummary[] for ids (order preserved), with owner + latest active/shipped stake joined. */
export async function projectSummariesByIds(ids: string[]): Promise<ProjectSummary[]> {
  if (ids.length === 0) return [];
  const rows = await db
    .select({ project: projects, owner: users })
    .from(projects)
    .innerJoin(users, eq(users.id, projects.userId))
    .where(inArray(projects.id, ids));
  const stakeRows = await db.select().from(stakes).where(inArray(stakes.projectId, ids)).orderBy(desc(stakes.createdAt));
  const stakeByProject = new Map<string, Stake>();
  for (const s of stakeRows) {
    if (SHOWN_STAKE_STATUSES.has(s.status) && !stakeByProject.has(s.projectId)) stakeByProject.set(s.projectId, s);
  }
  const byId = new Map(rows.map((r) => [r.project.id, toProjectSummary(r.project, r.owner, stakeByProject.get(r.project.id) ?? null)]));
  return ids.flatMap((id) => {
    const s = byId.get(id);
    return s ? [s] : [];
  });
}
