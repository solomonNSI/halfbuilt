import { and, db, eq, lt, stakes } from "@halfbuilt/db";
import { resolveMissed } from "./forfeit";

const SWEEP_EVERY_MS = 10 * 60 * 1000;
const BOOT_DELAY_MS = 30 * 1000;

/** Active stakes whose deadline has passed become `missed` (a twin, or the room pot). */
async function sweepMissedStakes(): Promise<void> {
  try {
    const due = await db
      .select()
      .from(stakes)
      .where(and(eq(stakes.status, "active"), lt(stakes.deadlineAt, new Date())));
    let marked = 0;
    for (const stake of due) {
      try {
        const missed = await resolveMissed(stake);
        if (missed) marked += 1;
      } catch (err) {
        console.error(`stake sweeper failed for ${stake.id}`, err instanceof Error ? err.message : err);
      }
    }
    if (marked > 0) console.log(`stake sweeper: marked ${marked} missed`);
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
