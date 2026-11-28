import type { AiSource } from "@halfbuilt/shared";
import { z } from "zod";
import { callOpenAi, getClient, isBreakerOpen, isStubMode, ModelOutputError, requestOptions, reviewModel } from "./openai";
import { meetupResponseSchema, responseFormat } from "./schema";
import { limitWords, pairTextOk, scrub } from "./text";

/** One builder's half, as shown to the Reviewer when writing the chat opener. */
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

const MEETUP_SYSTEM = `You write one sentence that opens a short chat between two builders.
Refer to them only as @<their login> and @<your login> from the user message. Do not invent or reuse any other person.
If what already works is a verb phrase, write "@<login> can …". If it is a noun phrase, write "@<login> has …".
Say where one of them stopped, in plain words.
End with one tiny thing they can try together in under 10 minutes, a smaller slice of what they already described. They are already in the same building; do not send them to a wall or a place.
At most 40 words. Exactly one sentence. No hype.
Do not say "you both build X" or talk about a shared category.
Do not invent a customer, place, or feature that their words do not already imply.`;

const MeetupReply = z.object({ prompt: z.string() });

function loginOf(side: MeetupSide): string {
  return side.login.replace(/^@/, "").trim() || "someone";
}

function clean(text: string | null | undefined): string {
  return scrub(text ?? "").replace(/[.]+$/g, "").trim();
}

function lead(side: MeetupSide): string {
  const login = loginOf(side);
  const works = clean(side.whatWorks);
  if (works) {
    if (/^(a|an|the|their)\b/i.test(works)) return `@${login} has ${works}`;
    return `@${login} can ${works}`;
  }
  return `@${login} has ${clean(side.purpose) || side.title}`;
}

function stall(side: MeetupSide): string | null {
  const stopped = clean(side.stoppedAt);
  if (!stopped) return null;
  const login = loginOf(side);
  if (/^(still|can't|cannot|doesn't|does not|keeps|manually)\b/i.test(stopped)) return `@${login} ${stopped}`;
  return `@${login} stopped at ${stopped}`;
}

function focusWord(works: string, stopped: string): string | null {
  const skip = new Set(["this", "that", "with", "from", "into", "your", "their", "have", "has", "still", "every", "turn", "into"]);
  const words = `${works} ${stopped}`
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((word) => word.length >= 4 && !skip.has(word));
  const counts = new Map<string, number>();
  for (const word of words) counts.set(word, (counts.get(word) ?? 0) + 1);
  const shared = [...counts.entries()].filter((entry) => entry[1] >= 2).map((entry) => entry[0]);
  shared.sort((a, b) => b.length - a.length || a.localeCompare(b));
  return shared[0] ?? words[0] ?? null;
}

/** Deterministic wall prompt when OpenAI is skipped. */
export function meetupFallback(a: MeetupSide, b: MeetupSide): string {
  const aHelpsB = Boolean(clean(a.whatWorks) && clean(b.stoppedAt));
  const bHelpsA = Boolean(clean(b.whatWorks) && clean(a.stoppedAt));
  const helper = bHelpsA && !aHelpsB ? b : a;
  const other = helper === a ? b : a;
  const focus = focusWord(clean(helper.whatWorks) || clean(helper.purpose), clean(other.stoppedAt) || clean(helper.stoppedAt));
  const trial = focus ? `one ${focus}` : "one small piece";
  const stopped = stall(other);
  const sentence = stopped
    ? `${lead(helper)}; ${stopped} — try ${trial} together.`
    : `${lead(a)}; ${lead(b)} — try ${trial} together.`;
  return limitWords(sentence.replace(/\s+/g, " ").trim(), 40);
}

function stripFences(content: string): string {
  const trimmed = content.trim();
  const fenced = /^```(?:json)?\s*([\s\S]*?)\s*```$/i.exec(trimmed);
  return (fenced?.[1] ?? trimmed).trim();
}

function sideBrief(side: MeetupSide, role: "A" | "B"): string {
  const works = clean(side.whatWorks);
  const stopped = clean(side.stoppedAt);
  const login = loginOf(side);
  return [
    `Builder ${role} login: @${login}`,
    `project: ${side.title}`,
    `what already works: ${works || clean(side.purpose) || side.title}`,
    stopped ? `where they stopped: ${stopped}` : "where they stopped: (not said)",
  ].join("\n");
}

async function requestMeetup(a: MeetupSide, b: MeetupSide, model?: string): Promise<string> {
  const completion = await getClient().chat.completions.create(
    {
      model: model?.trim() || reviewModel(),
      messages: [
        { role: "system", content: MEETUP_SYSTEM },
        {
          role: "user",
          content: `Write the one sentence. Refer to people only as @${loginOf(a)} and @${loginOf(b)}.\n\n${sideBrief(a, "A")}\n\n${sideBrief(b, "B")}`,
        },
      ],
      response_format: responseFormat("meetup_prompt", meetupResponseSchema),
    },
    requestOptions(),
  );
  const content = completion.choices[0]?.message?.content;
  if (!content) throw new ModelOutputError("empty meetup prompt");
  let raw: unknown;
  try {
    raw = JSON.parse(stripFences(content));
  } catch {
    throw new ModelOutputError("meetup prompt was not json");
  }
  const parsed = MeetupReply.safeParse(raw);
  if (!parsed.success) throw new ModelOutputError("meetup prompt failed schema");
  const prompt = limitWords(scrub(parsed.data.prompt), 40);
  const lower = prompt.toLowerCase();
  const sentences = prompt.split(/[.!?]/).filter((part) => part.trim().length > 0);
  if (sentences.length > 1) throw new ModelOutputError("meetup prompt was more than one sentence");
  if (/\b(whatworks|stoppedat|where they stopped)\b/i.test(prompt)) {
    throw new ModelOutputError("meetup prompt echoed a field label");
  }
  if (!pairTextOk(prompt, [loginOf(a), loginOf(b)], true)) {
    throw new ModelOutputError("meetup prompt used an invented name");
  }
  if (!lower.includes(`@${loginOf(a).toLowerCase()}`) || !lower.includes(`@${loginOf(b).toLowerCase()}`)) {
    throw new ModelOutputError("meetup prompt missed a login");
  }
  return prompt;
}

/** One concrete sentence: what each half already has, where one stopped, and one thing to try together. */
export async function meetupPrompt(a: MeetupSide, b: MeetupSide, model?: string): Promise<MeetupPromptResult> {
  if (isStubMode() || isBreakerOpen()) return { prompt: meetupFallback(a, b), source: "stub" };
  try {
    return { prompt: await callOpenAi(() => requestMeetup(a, b, model)), source: "openai" };
  } catch {
    return { prompt: meetupFallback(a, b), source: "stub" };
  }
}
