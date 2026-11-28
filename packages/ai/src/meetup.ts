import type { AiSource } from "@halfbuilt/shared";

/** One builder's half, as shown to the Reviewer when writing the "meet at the wall" prompt. */
export type MeetupSide = {
  login: string;
  title: string;
  purpose: string | null;
  /** "What already works?" */
  whatWorks: string | null;
  /** "Where did you stop?" */
  stoppedAt: string | null;
  tags: string[];
  stack: string[];
};

export type MeetupPromptResult = { prompt: string; source: AiSource };

/**
 * One concrete sentence for both screens: what each half already has and one thing to try together right now.
 * e.g. "Maya can turn a receipt photo into structured expenses; Deniz still types every receipt into his dashboard — try one café receipt together."
 */
export async function meetupPrompt(a: MeetupSide, b: MeetupSide): Promise<MeetupPromptResult> {
  const aHas = a.whatWorks ?? a.purpose ?? a.title;
  const bHas = b.whatWorks ?? b.purpose ?? b.title;
  return {
    prompt: `@${a.login} has ${aHas}; @${b.login} has ${bHas} — show each other where you stopped and try one thing together.`,
    source: "stub",
  };
}
