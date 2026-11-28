import { db, eq, sql, users, type User } from "@halfbuilt/db";
import type { GhUser } from "./client";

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

async function findByLogin(login: string): Promise<User | undefined> {
  const rows = await db
    .select()
    .from(users)
    .where(sql`lower(${users.githubLogin}) = ${login.toLowerCase()}`)
    .limit(1);
  return rows[0];
}

async function findByGithubId(githubId: number): Promise<User | undefined> {
  const rows = await db.select().from(users).where(eq(users.githubId, githubId)).limit(1);
  return rows[0];
}

function profileSet(profile: GhUser, verify: boolean) {
  return {
    githubLogin: profile.login,
    githubId: profile.githubId,
    name: profile.name,
    avatarUrl: profile.avatarUrl,
    bio: profile.bio,
    lastSeenAt: new Date(),
    ...(verify ? { verifiedAt: new Date() } : {}),
  };
}

async function updateUser(id: string, profile: GhUser, verify: boolean): Promise<User> {
  const rows = await db
    .update(users)
    .set({ ...profileSet(profile, verify), joinedAt: sql`coalesce(${users.joinedAt}, now())` })
    .where(eq(users.id, id))
    .returning();
  const user = rows[0];
  if (!user) throw new Error("Failed to update user");
  return user;
}

/** Find-or-create by lower(login), refreshing the canonical login and profile; marks the user as joined. Does not touch isSeed. */
export async function upsertGithubUser(profile: GhUser, opts: { verify: boolean }): Promise<User> {
  const existing = (await findByLogin(profile.login)) ?? (await findByGithubId(profile.githubId));
  if (existing) return updateUser(existing.id, profile, opts.verify);
  try {
    const rows = await db
      .insert(users)
      .values({
        ...profileSet(profile, opts.verify),
        verifiedAt: opts.verify ? new Date() : null,
        joinedAt: new Date(),
      })
      .returning();
    const user = rows[0];
    if (!user) throw new Error("Failed to create user");
    return user;
  } catch (err) {
    if (!isUniqueViolation(err)) throw err;
    const again = (await findByLogin(profile.login)) ?? (await findByGithubId(profile.githubId));
    if (!again) throw err;
    return updateUser(again.id, profile, opts.verify);
  }
}
