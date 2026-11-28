import { TWIN_LABEL_MAX_WORDS, TwinPick } from "@halfbuilt/shared";
import { z } from "zod";
import { callOpenAi, getClient, isBreakerOpen, isStubMode, ModelOutputError, requestOptions, reviewModel } from "./openai";
import { responseFormat, twinResponseSchema } from "./schema";
import { GENERIC_TWIN, clampUnit, clip, hashString, limitWords, scrub, tokenize } from "./text";
import type { TwinCandidate, TwinPickResult } from "./types";

const TWIN_SYSTEM = `You match unfinished software projects with their twins: other people building the same kind of thing.
Pick the 2 or 3 candidates that are genuinely similar. If only one is actually similar, return just that one.
Ignore generic overlap such as ai, agent, llm, nextjs, react, saas, app, web.
label: at most 6 words, in the style "both abandoned WhatsApp voice bots".
whyTalk: one sentence on why these two people should talk.
score: a number from 0 to 1.
Use only projectId values from the candidate list.`;

const LABEL_TEMPLATES: readonly ((keyword: string) => string)[] = [
  (keyword) => `both building ${keyword} tools`,
  (keyword) => `both abandoned ${keyword} bots`,
  (keyword) => `both stuck on ${keyword}`,
  (keyword) => `both unfinished ${keyword} work`,
  (keyword) => `both chasing ${keyword} ideas`,
];

const NO_OVERLAP_SCORE = 0.12;

function tokensOf(candidate: TwinCandidate): Set<string> {
  const blob = [...candidate.tags, ...candidate.stack, candidate.purpose].join(" ");
  return new Set(tokenize(blob).filter((token) => !GENERIC_TWIN.has(token)));
}

function jaccard(left: Set<string>, right: Set<string>): number {
  if (left.size === 0 && right.size === 0) return 0;
  let intersection = 0;
  for (const token of left) {
    if (right.has(token)) intersection += 1;
  }
  const union = left.size + right.size - intersection;
  return union === 0 ? 0 : intersection / union;
}

function sharedKeyword(me: TwinCandidate, other: TwinCandidate, shared: Set<string>): string {
  const meTags = new Set(me.tags.flatMap((tag) => tokenize(tag)));
  const otherTags = new Set(other.tags.flatMap((tag) => tokenize(tag)));
  const ranked = [...shared].sort((a, b) => {
    const aTag = meTags.has(a) && otherTags.has(a) ? 1 : 0;
    const bTag = meTags.has(b) && otherTags.has(b) ? 1 : 0;
    if (aTag !== bTag) return bTag - aTag;
    if (a.length !== b.length) return b.length - a.length;
    return a.localeCompare(b);
  });
  return ranked[0] ?? "similar";
}

function labelFor(me: TwinCandidate, other: TwinCandidate, keyword: string | null): string {
  if (!keyword) return "closest unfinished side project";
  const template = LABEL_TEMPLATES[hashString(`${me.projectId}:${other.projectId}:${keyword}`) % LABEL_TEMPLATES.length];
  return limitWords(template?.(keyword) ?? `both building ${keyword} tools`, TWIN_LABEL_MAX_WORDS);
}

function whyTalk(me: TwinCandidate, other: TwinCandidate, keyword: string | null): string {
  const mine = clip(scrub(me.purpose), 90).replace(/[.!?]+$/g, "");
  const theirs = clip(scrub(other.purpose), 90).replace(/[.!?]+$/g, "");
  if (keyword) {
    return `${me.ownerLogin} (${mine}) and ${other.ownerLogin} (${theirs}) are both still circling ${keyword}.`;
  }
  return `${me.ownerLogin} (${mine}) and ${other.ownerLogin} (${theirs}) are the closest unfinished pair here.`;
}

function shortlist(me: TwinCandidate, candidates: TwinCandidate[]): TwinCandidate[] {
  const seen = new Set<string>();
  const out: TwinCandidate[] = [];
  for (const candidate of candidates) {
    if (!candidate.projectId || candidate.projectId === me.projectId || seen.has(candidate.projectId)) continue;
    seen.add(candidate.projectId);
    out.push(candidate);
    if (out.length === 8) break;
  }
  return out;
}

export function stubPickTwins(me: TwinCandidate, candidates: TwinCandidate[]): TwinPick[] {
  const mine = tokensOf(me);
  const ranked = shortlist(me, candidates)
    .map((candidate) => {
      const theirs = tokensOf(candidate);
      const shared = new Set([...mine].filter((token) => theirs.has(token)));
      return { candidate, score: jaccard(mine, theirs), shared };
    })
    .sort((a, b) => b.score - a.score || a.candidate.projectId.localeCompare(b.candidate.projectId));

  const overlapping = ranked.filter((item) => item.score > 0).slice(0, 3);
  const chosen =
    overlapping.length > 0
      ? overlapping
      : ranked.slice(0, 1).map((item) => ({ ...item, score: NO_OVERLAP_SCORE }));

  const picks: TwinPick[] = [];
  for (const item of chosen) {
    const keyword = item.shared.size > 0 ? sharedKeyword(me, item.candidate, item.shared) : null;
    const parsed = TwinPick.safeParse({
      projectId: item.candidate.projectId,
      label: labelFor(me, item.candidate, keyword),
      whyTalk: whyTalk(me, item.candidate, keyword),
      score: clampUnit(item.score),
    });
    if (parsed.success) picks.push(parsed.data);
  }
  return picks;
}

function stripFences(content: string): string {
  const trimmed = content.trim();
  const fenced = /^```(?:json)?\s*([\s\S]*?)\s*```$/i.exec(trimmed);
  return (fenced?.[1] ?? trimmed).trim();
}

function normalizePicks(raw: unknown, allowed: ReadonlySet<string>): TwinPick[] {
  const ModelPicks = z.object({
    picks: z.array(
      z.object({
        projectId: z.string(),
        label: z.string(),
        whyTalk: z.string(),
        score: z.number(),
      }),
    ),
  });
  const parsed = ModelPicks.safeParse(raw);
  if (!parsed.success) throw new ModelOutputError("twin picks failed schema");
  const picks: TwinPick[] = [];
  const seen = new Set<string>();
  const ordered = [...parsed.data.picks].sort((a, b) => b.score - a.score || a.projectId.localeCompare(b.projectId));
  for (const pick of ordered) {
    if (!allowed.has(pick.projectId) || seen.has(pick.projectId)) continue;
    const label = limitWords(scrub(pick.label), TWIN_LABEL_MAX_WORDS) || "both similar projects";
    const talk = scrub(pick.whyTalk) || "You are building the same unfinished thing.";
    const valid = TwinPick.safeParse({
      projectId: pick.projectId,
      label,
      whyTalk: talk,
      score: clampUnit(pick.score),
    });
    if (!valid.success) continue;
    seen.add(pick.projectId);
    picks.push(valid.data);
    if (picks.length === 3) break;
  }
  return picks;
}

async function requestTwins(me: TwinCandidate, candidates: TwinCandidate[]): Promise<TwinPick[]> {
  const completion = await getClient().chat.completions.create(
    {
      model: reviewModel(),
      messages: [
        { role: "system", content: TWIN_SYSTEM },
        {
          role: "user",
          content: JSON.stringify({
            me: {
              projectId: me.projectId,
              ownerLogin: me.ownerLogin,
              title: me.title,
              purpose: me.purpose,
              tags: me.tags,
              stack: me.stack,
            },
            candidates: candidates.map((candidate) => ({
              projectId: candidate.projectId,
              ownerLogin: candidate.ownerLogin,
              title: candidate.title,
              purpose: candidate.purpose,
              tags: candidate.tags,
              stack: candidate.stack,
            })),
          }),
        },
      ],
      response_format: responseFormat("twin_picks", twinResponseSchema),
    },
    requestOptions(),
  );
  const content = completion.choices[0]?.message?.content;
  if (!content) throw new ModelOutputError("empty twin picks");
  let raw: unknown;
  try {
    raw = JSON.parse(stripFences(content));
  } catch {
    throw new ModelOutputError("twin picks were not json");
  }
  return normalizePicks(raw, new Set(candidates.map((candidate) => candidate.projectId)));
}

export async function pickTwins(me: TwinCandidate, candidates: TwinCandidate[]): Promise<TwinPickResult> {
  const list = shortlist(me, candidates);
  if (list.length === 0) return { picks: [], source: "stub" };
  if (isStubMode() || isBreakerOpen()) return { picks: stubPickTwins(me, list), source: "stub" };
  try {
    const picks = await callOpenAi(() => requestTwins(me, list));
    if (picks.length === 0) return { picks: stubPickTwins(me, list), source: "stub" };
    return { picks, source: "openai" };
  } catch {
    return { picks: stubPickTwins(me, list), source: "stub" };
  }
}
