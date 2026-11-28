/**
 * Local demo helper: verified user + reviewed unpushed project + signed hb_session cookie.
 * Run (prints no secrets):
 *   cd halfbuilt && export SOPS_AGE_KEY_FILE=~/.config/sops/age/keys.txt && \
 *   sops exec-env secrets/dev.enc.yaml 'pnpm --filter @halfbuilt/api exec tsx src/stakes/dev-session.ts'
 */
import { createHmac, randomBytes } from "node:crypto";
import { closeDb, db, projects, sessions, users } from "@halfbuilt/db";
import { SESSION_COOKIE } from "@halfbuilt/shared";
import { env } from "../env";

function signedSessionCookie(sessionId: string): string {
  const mac = createHmac("sha256", env.SESSION_SECRET).update(sessionId).digest("base64").replace(/=+$/, "");
  return `${SESSION_COOKIE}=${encodeURIComponent(`s:${sessionId}.${mac}`)}`;
}

async function main(): Promise<void> {
  const stamp = Date.now().toString(36);
  const [user] = await db
    .insert(users)
    .values({
      githubLogin: `stakedemo${stamp}`,
      name: "Stake Demo",
      verifiedAt: new Date(),
    })
    .returning();
  if (!user) throw new Error("could not insert user");

  const [project] = await db
    .insert(projects)
    .values({
      userId: user.id,
      source: "unpushed",
      title: "Stake demo",
      description: "Local stake-to-revive rehearsal project.",
      purpose: "Prove the €5 stake unlocks the report and refunds when you ship.",
      oneLiner: "A deadline with a refund attached.",
      stage: "stalled",
      percentBuilt: 62,
      verdict: "real",
      tags: ["demo", "stake"],
      stack: ["typescript"],
      scanStatus: "reviewed",
      reviewSource: "stub",
      selected: true,
      review: {
        verdict: "real",
        purpose: "Prove the €5 stake unlocks the report and refunds when you ship.",
        oneLiner: "A deadline with a refund attached.",
        stage: "stalled",
        percentBuilt: 62,
        tags: ["demo", "stake"],
        stack: ["typescript"],
        missingToFinish: ["Deploy a URL", "Paste it on the stake page", "Let Mollie refund the €5"],
        whyItDied: "The last mile never got a deadline.",
        finishingPlan: ["Put anything that returns 200 on a URL", "Submit that URL", "Watch the stake flip to refunded"],
        otherHalf: "Someone who ships the URL before the countdown hits zero.",
        lookingFor: "finisher",
        halfbuiltScore: 80,
      },
    })
    .returning();
  if (!project) throw new Error("could not insert project");

  const sessionId = randomBytes(24).toString("base64url");
  const expiresAt = new Date(Date.now() + 30 * 86_400_000);
  await db.insert(sessions).values({ id: sessionId, userId: user.id, expiresAt });

  console.log(
    JSON.stringify({
      userId: user.id,
      projectId: project.id,
      cookieHeader: signedSessionCookie(sessionId),
    }),
  );
}

try {
  await main();
} catch (err) {
  console.error(err instanceof Error ? err.message : "dev-session failed");
  process.exitCode = 1;
} finally {
  await closeDb();
}
