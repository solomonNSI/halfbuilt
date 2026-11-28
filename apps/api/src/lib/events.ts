import { db, events } from "@halfbuilt/db";
import type { EventKind } from "@halfbuilt/shared";

/** Append to the /wall spotlight feed. Never throws (the wall is not worth failing a request for). */
export async function recordEvent(
  kind: EventKind,
  userId: string,
  refs: { projectId?: string | null; stakeId?: string | null; meetupId?: string | null } = {},
): Promise<void> {
  try {
    await db.insert(events).values({
      kind,
      userId,
      projectId: refs.projectId ?? null,
      stakeId: refs.stakeId ?? null,
      meetupId: refs.meetupId ?? null,
    });
  } catch (err) {
    console.error("recordEvent failed", kind, err);
  }
}
