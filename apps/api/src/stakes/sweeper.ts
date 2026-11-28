import { and, db, eq, lt, stakes } from "@halfbuilt/db";
import { recordEvent } from "../lib/events";

const SWEEP_EVERY_MS = 10 * 60 * 1000;
const BOOT_DELAY_MS = 30 * 1000;

/** Active stakes whose deadline has passed become `missed` (the pot). */
async function sweepMissedStakes(): Promise<void> {
  try {
    const missed = await db
      .update(stakes)
      .set({ status: "missed" })
      .where(and(eq(stakes.status, "active"), lt(stakes.deadlineAt, new Date())))
      .returning();
    for (const stake of missed) {
      await recordEvent("missed", stake.userId, { projectId: stake.projectId, stakeId: stake.id });
    }
    if (missed.length > 0) console.log(`stake sweeper: marked ${missed.length} missed`);
  } catch (err) {
    console.error("stake sweeper failed", err instanceof Error ? err.message : err);
  }
}

/** Every 10 minutes, and once 30s after boot. Timers are unref'd so they don't hold the process open. */
export function startStakeSweeper(): void {
  setTimeout(() => {
    void sweepMissedStakes();
  }, BOOT_DELAY_MS).unref();

  setInterval(() => {
    void sweepMissedStakes();
  }, SWEEP_EVERY_MS).unref();
}
