import { TWIN_LABEL_MAX_WORDS, TwinPick } from "@halfbuilt/shared";
import { z } from "zod";
import { callOpenAi, getClient, isBreakerOpen, isStubMode, ModelOutputError, requestOptions, reviewModel } from "./openai";
import { responseFormat, twinResponseSchema } from "./schema";
import { clampUnit, clip, hashString, limitWords, scrub } from "./text";
import type { TwinCandidate, TwinPickResult } from "./types";

const TWIN_SYSTEM = `You match unfinished software projects with their twins: other people building the same kind of thing.
Pick the 2 or 3 candidates that are genuinely similar. If only one is actually similar, return just that one.
Ignore generic overlap such as ai, agent, llm, nextjs, react, saas, app, web.
label: at most 6 words, in the style "both abandoned WhatsApp voice bots".
whyTalk: one sentence on why these two people should talk.
score: a number from 0 to 1.
Use only projectId values from the candidate list.`;

/** Earlier entries are more specific. Keys are matched on word boundaries. */
const DOMAINS: ReadonlyArray<{ noun: string; keys: readonly string[] }> = [
  { noun: "whatsapp bots", keys: ["whatsapp"] },
  { noun: "messaging bots", keys: ["sms", "telegram", "imessage", "discord", "whatsapp"] },
  { noun: "daos", keys: ["dao", "daos"] },
  { noun: "wallets", keys: ["wallet", "wallets"] },
  { noun: "recommenders", keys: ["recommender", "recommendation", "recommendations"] },
  { noun: "reminders", keys: ["reminder", "reminders"] },
  { noun: "scrapers", keys: ["scraper", "scrapers", "scraping", "crawler"] },
  { noun: "compilers", keys: ["compiler", "compilers", "interpreter", "parser"] },
  { noun: "clis", keys: ["cli", "clis"] },
  { noun: "react hooks", keys: ["hook", "hooks"] },
  { noun: "extensions", keys: ["extension", "extensions", "plugin", "plugins"] },
  { noun: "dashboards", keys: ["dashboard", "dashboards"] },
  { noun: "bots", keys: ["bot", "bots"] },
  { noun: "games", keys: ["game", "games", "chess", "roguelike", "gameplay"] },
  { noun: "voice tools", keys: ["transcription", "transcript", "transcripts", "voice"] },
  { noun: "notes apps", keys: ["notes", "notebook", "notepad"] },
  { noun: "ml models", keys: ["pytorch", "tensorflow", "sklearn", "machine learning"] },
  { noun: "crypto tools", keys: ["crypto", "web3", "blockchain", "ethereum", "solidity", "defi", "nft"] },
];

const LANGUAGE_NAMES: ReadonlyArray<{ token: string; label: string }> = [
  { token: "typescript", label: "TypeScript" },
  { token: "javascript", label: "JavaScript" },
  { token: "python", label: "Python" },
  { token: "rust", label: "Rust" },
  { token: "golang", label: "Go" },
  { token: "swift", label: "Swift" },
  { token: "kotlin", label: "Kotlin" },
  { token: "ruby", label: "Ruby" },
  { token: "java", label: "Java" },
  { token: "dart", label: "Dart" },
];

const VERBS = ["abandoned", "chasing", "stuck on", "half-built", "parked"] as const;

const GENERIC_SCORE = 0.12;

type MatchKind = "domain" | "stack" | "era" | "stage" | "none";

function candidateText(candidate: TwinCandidate): string {
  return [candidate.title, candidate.purpose, candidate.description ?? "", ...(candidate.topics ?? []), ...candidate.tags, ...candidate.stack]
    .join(" ")
    .toLowerCase();
}

function mentions(text: string, key: string): boolean {
  const escaped = key.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return new RegExp(`(?:^|[^a-z0-9])${escaped}(?:[^a-z0-9]|$)`, "i").test(text);
}

function domainNouns(text: string): string[] {
  const nouns: string[] = [];
  for (const domain of DOMAINS) {
    const hit = domain.keys.some((key) => mentions(text, key));
    if (!hit) continue;
    if (domain.noun === "react hooks" && !mentions(text, "react")) continue;
    nouns.push(domain.noun);
  }
  return nouns;
}

function languageOf(candidate: TwinCandidate, text: string): string | null {
  const stackTokens = candidate.stack.map((item) => item.toLowerCase().replace(/[^a-z0-9+#]/g, ""));
  for (const language of LANGUAGE_NAMES) {
    if (stackTokens.includes(language.token) || mentions(text, language.token)) return language.label;
  }
  if (stackTokens.includes("go") || mentions(text, "golang")) return "Go";
  return null;
}

function yearOf(iso: string | null | undefined): number | null {
  if (!iso) return null;
  const parsed = Date.parse(iso);
  if (Number.isNaN(parsed)) return null;
  return new Date(parsed).getUTCFullYear();
}

function knownText(candidate: TwinCandidate): boolean {
  return candidateText(candidate).trim().length > 0;
}

function verbFor(me: TwinCandidate, other: TwinCandidate, noun: string): string {
  const index = hashString(`${me.projectId}:${other.projectId}:${noun}`) % VERBS.length;
  return VERBS[index] ?? "chasing";
}

function bothLabel(phrase: string): string {
  return limitWords(`both ${phrase}`.replace(/\s+/g, " ").trim(), TWIN_LABEL_MAX_WORDS);
}

function labelFor(me: TwinCandidate, other: TwinCandidate, kind: MatchKind, noun: string | null): string {
  if (kind === "domain" && noun) return bothLabel(`${verbFor(me, other, noun)} ${noun}`);
  if (kind === "stack" && noun) {
    const stalled = me.stage === "stalled" && other.stage === "stalled";
    return bothLabel(stalled ? `stalled ${noun} side projects` : `${noun} side projects`);
  }
  if (kind === "era" && noun) {
    const templates = [`quiet since ${noun}`, `abandoned in ${noun}`];
    const index = hashString(`${me.projectId}:${other.projectId}:era`) % templates.length;
    return bothLabel(templates[index] ?? `quiet since ${noun}`);
  }
  if (kind === "stage" && me.stage && me.stage === other.stage) return bothLabel(`${me.stage} side projects`);
  if (!knownText(me) && !knownText(other)) return "closest unfinished side project";
  return "both unfinished side projects";
}

function whyTalk(me: TwinCandidate, other: TwinCandidate, noun: string | null): string {
  const mine = clip(scrub(me.purpose) || me.title, 80).replace(/[.!?]+$/g, "");
  const theirs = clip(scrub(other.purpose) || other.title, 80).replace(/[.!?]+$/g, "");
  const shared = noun ? `unfinished ${noun}` : "unfinished projects";
  return `${me.ownerLogin}'s ${me.title} (${mine}) and ${other.ownerLogin}'s ${other.title} (${theirs}) are both ${shared}.`;
}

function matchOf(me: TwinCandidate, other: TwinCandidate): { kind: MatchKind; noun: string | null; score: number } {
  const mine = candidateText(me);
  const theirs = candidateText(other);
  const sharedDomains = domainNouns(mine).filter((noun) => domainNouns(theirs).includes(noun));
  const domain = sharedDomains[0] ?? null;
  if (domain) {
    const alsoStack = languageOf(me, mine) !== null && languageOf(me, mine) === languageOf(other, theirs);
    return { kind: "domain", noun: domain, score: alsoStack ? 0.84 : 0.74 };
  }
  const language = languageOf(me, mine);
  if (language && language === languageOf(other, theirs)) {
    const stalled = me.stage === "stalled" && other.stage === "stalled";
    return { kind: "stack", noun: language, score: stalled ? 0.56 : 0.46 };
  }
  const year = yearOf(me.pushedAt);
  const currentYear = new Date().getUTCFullYear();
  if (year !== null && year === yearOf(other.pushedAt) && year <= currentYear - 1) {
    return { kind: "era", noun: String(year), score: me.stage && me.stage === other.stage ? 0.34 : 0.28 };
  }
  if (me.stage && me.stage === other.stage) return { kind: "stage", noun: me.stage, score: 0.22 };
  return { kind: "none", noun: null, score: GENERIC_SCORE };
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

function talkAbout(kind: MatchKind, noun: string | null): string | null {
  if (!noun) return null;
  if (kind === "domain") return noun;
  if (kind === "stack" || kind === "stage") return `${noun} projects`;
  if (kind === "era") return `projects from ${noun}`;
  return null;
}

export function stubPickTwins(me: TwinCandidate, candidates: TwinCandidate[]): TwinPick[] {
  const ranked = shortlist(me, candidates)
    .map((candidate) => ({ candidate, ...matchOf(me, candidate) }))
    .sort((a, b) => b.score - a.score || a.candidate.projectId.localeCompare(b.candidate.projectId));

  const strong = ranked.filter((item) => item.kind === "domain" || item.kind === "stack");
  const medium = ranked.filter((item) => item.kind === "era" || item.kind === "stage");
  const chosen = strong.length > 0 ? strong.slice(0, 3) : medium.length > 0 ? medium.slice(0, 2) : ranked.slice(0, 1);

  const picks: TwinPick[] = [];
  for (const item of chosen) {
    const parsed = TwinPick.safeParse({
      projectId: item.candidate.projectId,
      label: labelFor(me, item.candidate, item.kind, item.noun),
      whyTalk: whyTalk(me, item.candidate, talkAbout(item.kind, item.noun)),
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
