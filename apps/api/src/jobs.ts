import { startStakeSweeper } from "./stakes/sweeper";

/** Long-running in-process jobs, started once the server listens. */
export function startBackgroundJobs(): void {
  startStakeSweeper();
}
