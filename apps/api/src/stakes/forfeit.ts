import { and, asc, db, eq, gt, inArray, isNotNull, lte, stakes, users, type Stake } from "@halfbuilt/db";
import type { TwinAtStake, UserPublic } from "@halfbuilt/shared";
import { getTwinsForProject } from "../graph/twins";
import { recordEvent } from "../lib/events";
import { toUserPublic } from "../lib/serialize";

const SHIPPED_STATUSES = ["shipped", "refunded"] as const;
const TWIN_CAP = 3;

/**
 * Mark an active stake missed. The earliest twin who shipped after `paidAt` and
 * by `deadlineAt` takes the €5; a null beneficiary is the room pot.
 * Idempotent: the update only matches `active`.
 */
export async function resolveMissed(stake: Stake): Promise<Stake | null> {
  if (stake.status !== "active") return null;

  const forfeitToUserId = await earliestShipper(stake);
  const updated = await db
    .update(stakes)
    .set({ status: "missed", forfeitToUserId })
    .where(and(eq(stakes.id, stake.id), eq(stakes.status, "active")))
    .returning();
  const row = updated[0];
  if (!row) return null;

  await recordEvent("missed", row.userId, { projectId: row.projectId, stakeId: row.id });
  return row;
}

/** Up to three twins of this project. `shipped` means that project has a shipped or refunded stake. */
export async function loadTwinsAtStake(projectId: string): Promise<TwinAtStake[]> {
  const twins = (await getTwinsForProject(projectId)).slice(0, TWIN_CAP);
  if (twins.length === 0) return [];

  const projectIds = twins.map((twin) => twin.theirs.id);
  const rows = await db
    .select({ projectId: stakes.projectId })
    .from(stakes)
    .where(and(inArray(stakes.projectId, projectIds), inArray(stakes.status, [...SHIPPED_STATUSES])));
  const shipped = new Set(rows.map((row) => row.projectId));

  return twins.map((twin) => ({
    user: twin.theirOwner,
    project: twin.theirs,
    label: twin.label,
    shipped: shipped.has(twin.theirs.id),
  }));
}

export async function loadForfeitUser(userId: string | null): Promise<UserPublic | null> {
  if (!userId) return null;
  const rows = await db.select().from(users).where(eq(users.id, userId)).limit(1);
  const user = rows[0];
  return user ? toUserPublic(user) : null;
}

async function earliestShipper(stake: Stake): Promise<string | null> {
  const paidAt = stake.paidAt;
  if (!paidAt) return null;

  const twins = await getTwinsForProject(stake.projectId);
  const projectIds = [...new Set(twins.map((twin) => twin.theirs.id))];
  if (projectIds.length === 0) return null;

  const rows = await db
    .select({ userId: stakes.userId })
    .from(stakes)
    .where(
      and(
        inArray(stakes.projectId, projectIds),
        inArray(stakes.status, [...SHIPPED_STATUSES]),
        isNotNull(stakes.shippedAt),
        gt(stakes.shippedAt, paidAt),
        lte(stakes.shippedAt, stake.deadlineAt),
      ),
    )
    .orderBy(asc(stakes.shippedAt), asc(stakes.id))
    .limit(1);

  return rows[0]?.userId ?? null;
}
