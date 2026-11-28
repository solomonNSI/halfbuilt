import { TWIN_LABEL_MAX_WORDS, TwinPick } from "@halfbuilt/shared";
import { z } from "zod";
import { callOpenAi, getClient, isBreakerOpen, isStubMode, ModelOutputError, requestOptions, reviewModel } from "./openai";
import { responseFormat, twinResponseSchema } from "./schema";
import { GENERIC_TWIN, clampUnit, clip, hashString, limitWords, pairTextOk, scrub, tokenize } from "./text";
import type { TwinCandidate, TwinPickResult } from "./types";

/** Words that do not name the shared thing inside a "both …" label. */
const LABEL_FILLER = new Set([
  "a", "an", "the", "both", "stuck", "on", "stalled", "abandoned", "chasing", "parked",
  "unfinished", "similar", "quiet", "since", "side", "same", "just", "still", "project",
  "projects", "thing", "things", "stuff", "work", "app", "apps", "and", "with", "for",
  "their", "shared", "open", "left", "half", "built", "half-built", "in", "of", "to",
  "into", "your", "our", "some", "any", "really", "very", "two", "pair", "pairs", "also",
  "all", "its", "they", "them", "are", "is", "was",
]);

const LABEL_FRAMES: readonly {
  pattern: string;
  overhead: number;
  double: boolean;
  render: (thing: string) => string;
}[] = [
  { pattern: "two half-built {thing}", overhead: 3, double: false, render: (thing) => `two half-built ${thing}` },
  { pattern: "{thing}, neither shipped", overhead: 2, double: false, render: (thing) => `${thing}, neither shipped` },
  { pattern: "parked {thing}, twice", overhead: 2, double: false, render: (thing) => `parked ${thing}, twice` },
  { pattern: "rival {thing}", overhead: 1, double: false, render: (thing) => `rival ${thing}` },
  { pattern: "same {itch}, different stacks", overhead: 3, double: false, render: (thing) => `same ${thing}, different stacks` },
  { pattern: "{thing} vs {thing}", overhead: 1, double: true, render: (thing) => `${thing} vs ${thing}` },
  { pattern: "{thing}, still open", overhead: 2, double: false, render: (thing) => `${thing}, still open` },
  { pattern: "matching {thing} gap", overhead: 2, double: false, render: (thing) => `matching ${thing} gap` },
];

function framePattern(index: number): string {
  return LABEL_FRAMES[index]?.pattern ?? "{thing}";
}

const TWIN_SYSTEM = `You match unfinished projects. Prefer a complement: one builder's what already works fills the other's where-they-stopped.
Same-thing overlap is the fallback, not the goal. Ignore generic overlap such as ai, agent, llm, nextjs, react, saas, app, web.
Pick the 2 or 3 best candidates. If only one is real, return just that one.
label: at most 6 words, lowercase. Name the concrete shared thing. Vary the framing. Never start a label with "both stuck on".
Walk this list in order and use the first pattern that fits. Do not reuse a pattern within one response. "${framePattern(6)}" is only for a pair that fits nothing earlier. Do not default to it.
- stacks differ and the itch is the same → ${framePattern(4)}
- one builder's working piece is the other's stop → ${framePattern(5)}
- two different products share one noun → ${framePattern(3)}
- both went quiet → ${framePattern(2)}
- nothing has shipped → ${framePattern(1)}
- each holds the piece the other lacks → ${framePattern(7)}
- both are mid-build on one noun → ${framePattern(0)}
- none of the above → ${framePattern(6)}
{thing} and {itch} stand in for the shared noun. No person names. Fill the placeholder. Do not copy the braces.
whyTalk: one sentence shaped like "@<their login> has <what already works>, @<your login> needs <where they stopped> — try <one tiny action> together."
Refer to people only by the @logins in the user message. Do not invent or reuse any other person.
score: 0 to 1, higher when what already works fills where they stopped.
Use only projectId values from the candidate list.`;

function contentWords(phrase: string): string[] {
  return phrase
    .toLowerCase()
    .replace(/[.,;:!?"'`]+/g, " ")
    .split(/\s+/)
    .map((word) => word.trim())
    .filter((word) => word.length > 0 && !LABEL_FILLER.has(word));
}

function startsBothStuck(label: string): boolean {
  return /^both\s+stuck\s+on\b/i.test(label.trim());
}

/** "both similar projects" and the other fillers that name no concrete thing. */
function genericBoth(label: string): boolean {
  const trimmed = label.trim();
  if (!/^both\b/i.test(trimmed)) return false;
  if (/\b(?:19|20)\d{2}\b/.test(trimmed)) return false;
  return contentWords(trimmed).length === 0;
}

function fitThing(words: string[], maxWords: number): string {
  const source = words.length > 0 ? words : ["side", "projects"];
  return source.slice(0, Math.max(1, maxWords)).join(" ");
}

function variedLabel(words: string[], leftId: string, rightId: string): string {
  const seedIds = [leftId, rightId].sort();
  const index = hashString(`${seedIds[0] ?? ""}:${seedIds[1] ?? ""}`) % LABEL_FRAMES.length;
  const frame = LABEL_FRAMES[index] ?? LABEL_FRAMES[0];
  if (!frame) return "two half-built side projects";
  const budget = frame.double
    ? Math.max(1, Math.floor((TWIN_LABEL_MAX_WORDS - frame.overhead) / 2))
    : Math.max(1, TWIN_LABEL_MAX_WORDS - frame.overhead);
  return limitWords(frame.render(fitThing(words, budget)), TWIN_LABEL_MAX_WORDS);
}

/** Rewrite monotone "both stuck on …" labels. Other labels pass through, capped at 6 words. */
export function settleTwinLabel(label: string, leftId: string, rightId: string): string {
  const trimmed = label.trim();
  if (!trimmed) return variedLabel([], leftId, rightId);
  if (!startsBothStuck(trimmed) && !genericBoth(trimmed)) return limitWords(trimmed, TWIN_LABEL_MAX_WORDS);
  return variedLabel(contentWords(trimmed), leftId, rightId);
}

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

type MatchKind = "complement" | "domain" | "stack" | "era" | "stage" | "none";

function candidateText(candidate: TwinCandidate): string {
  return [
    candidate.title,
    candidate.purpose,
    candidate.description ?? "",
    candidate.whatWorks ?? "",
    candidate.stoppedAt ?? "",
    ...(candidate.topics ?? []),
    ...candidate.tags,
    ...candidate.stack,
  ]
    .join(" ")
    .toLowerCase();
}

function detailTokens(text: string | null | undefined): string[] {
  return tokenize(text ?? "").filter((token) => !GENERIC_TWIN.has(token));
}

function longestToken(tokens: string[]): string | null {
  return [...tokens].sort((a, b) => b.length - a.length || a.localeCompare(b))[0] ?? null;
}

function sharedDetail(left: string | null | undefined, right: string | null | undefined): string[] {
  const rightTokens = new Set(detailTokens(right));
  const shared = detailTokens(left).filter((token) => rightTokens.has(token));
  return [...new Set(shared)].sort((a, b) => b.length - a.length || a.localeCompare(b));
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
  if (kind === "complement" && noun) {
    const verb = verbFor(me, other, noun);
    const object = noun.endsWith("s") ? noun : `${noun}s`;
    return bothLabel(`${verb} ${object}`);
  }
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

function plain(text: string | null | undefined): string {
  return scrub(text ?? "").replace(/[.]+$/g, "").trim();
}

function atLogin(owner: string): string {
  return `@${owner.replace(/^@/, "")}`;
}

function hasClause(owner: string, works: string): string {
  const who = atLogin(owner);
  if (/^(a|an|the|their)\b/i.test(works)) return `${who} has ${works}`;
  return `${who} has a way to ${works}`;
}

function needsClause(owner: string, stopped: string): string {
  const who = atLogin(owner);
  if (/^still\s+/i.test(stopped)) return `${who} needs to move past this (${stopped})`;
  return `${who} needs ${stopped}`;
}

function concreteWhy(me: TwinCandidate, other: TwinCandidate): string | null {
  const meWorks = plain(me.whatWorks);
  const otherWorks = plain(other.whatWorks);
  const meStop = plain(me.stoppedAt);
  const otherStop = plain(other.stoppedAt);
  const meFillsOther = sharedDetail(meWorks, otherStop);
  const otherFillsMe = sharedDetail(otherWorks, meStop);
  const meHelps = Boolean(meWorks && otherStop) && (meFillsOther.length > 0 || otherFillsMe.length === 0);
  const otherHelps = Boolean(otherWorks && meStop) && otherFillsMe.length > 0;
  if (meHelps && (!otherHelps || meFillsOther.length >= otherFillsMe.length)) {
    const focus = meFillsOther[0] ?? longestToken(detailTokens(otherStop)) ?? "small piece";
    return `${hasClause(me.ownerLogin, clip(meWorks, 80))}, ${needsClause(other.ownerLogin, clip(otherStop, 80))} — try one ${focus} together.`;
  }
  if (otherWorks && meStop) {
    const focus = otherFillsMe[0] ?? longestToken(detailTokens(meStop)) ?? "small piece";
    return `${hasClause(other.ownerLogin, clip(otherWorks, 80))}, ${needsClause(me.ownerLogin, clip(meStop, 80))} — try one ${focus} together.`;
  }
  if (meWorks && otherWorks) {
    return `${hasClause(me.ownerLogin, clip(meWorks, 70))}, ${hasClause(other.ownerLogin, clip(otherWorks, 70))} — try one piece of that together.`;
  }
  return null;
}

function whyTalk(me: TwinCandidate, other: TwinCandidate, noun: string | null): string {
  const concrete = concreteWhy(me, other);
  if (concrete) return concrete;
  const mine = clip(scrub(me.purpose) || me.title, 80).replace(/[.!?]+$/g, "");
  const theirs = clip(scrub(other.purpose) || other.title, 80).replace(/[.!?]+$/g, "");
  const shared = noun ? `unfinished ${noun}` : "unfinished projects";
  return `${atLogin(me.ownerLogin)}'s ${me.title} (${mine}) and ${atLogin(other.ownerLogin)}'s ${other.title} (${theirs}) are both ${shared}.`;
}

function matchOf(me: TwinCandidate, other: TwinCandidate): { kind: MatchKind; noun: string | null; score: number } {
  const mineWorks = plain(me.whatWorks);
  const otherWorks = plain(other.whatWorks);
  const meFills = sharedDetail(mineWorks, other.stoppedAt);
  const otherFills = sharedDetail(otherWorks, me.stoppedAt);
  const complement = meFills.length >= otherFills.length ? meFills : otherFills;
  const complementNoun = complement[0] ?? null;
  if (complementNoun) return { kind: "complement", noun: complementNoun, score: 0.92 };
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

  const strong = ranked.filter((item) => item.kind === "complement" || item.kind === "domain" || item.kind === "stack");
  const medium = ranked.filter((item) => item.kind === "era" || item.kind === "stage");
  const chosen = strong.length > 0 ? strong.slice(0, 3) : medium.length > 0 ? medium.slice(0, 2) : ranked.slice(0, 1);

  const picks: TwinPick[] = [];
  for (const item of chosen) {
    const label = settleTwinLabel(
      labelFor(me, item.candidate, item.kind, item.noun),
      me.projectId,
      item.candidate.projectId,
    );
    const parsed = TwinPick.safeParse({
      projectId: item.candidate.projectId,
      label,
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

function normalizePicks(raw: unknown, allowed: ReadonlySet<string>, meId: string): TwinPick[] {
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
    const label = settleTwinLabel(scrub(pick.label) || "both similar projects", meId, pick.projectId);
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
          content: [
            `Builder A login: @${me.ownerLogin}`,
            "Refer to people only by the @logins below. Do not use any other name.",
            'Each label is at most 6 words and names the concrete shared thing. Walk the pattern list in order. Never start a label with "both stuck on". Do not use "still open" unless no earlier pattern fits.',
            JSON.stringify({
              me: {
                projectId: me.projectId,
                login: `@${me.ownerLogin}`,
                title: me.title,
                purpose: me.purpose,
                tags: me.tags,
                stack: me.stack,
                whatAlreadyWorks: me.whatWorks ?? null,
                whereTheyStopped: me.stoppedAt ?? null,
              },
              candidates: candidates.map((candidate) => ({
                projectId: candidate.projectId,
                login: `@${candidate.ownerLogin}`,
                title: candidate.title,
                purpose: candidate.purpose,
                tags: candidate.tags,
                stack: candidate.stack,
                whatAlreadyWorks: candidate.whatWorks ?? null,
                whereTheyStopped: candidate.stoppedAt ?? null,
              })),
            }),
          ].join("\n"),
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
  const allowed = new Set(candidates.map((candidate) => candidate.projectId));
  return guardPicks(me, candidates, normalizePicks(raw, allowed, me.projectId));
}

function guardPicks(me: TwinCandidate, candidates: TwinCandidate[], picks: TwinPick[]): TwinPick[] {
  const byId = new Map(candidates.map((candidate) => [candidate.projectId, candidate]));
  return picks.map((pick) => {
    const other = byId.get(pick.projectId);
    if (!other) return pick;
    const logins = [me.ownerLogin, other.ownerLogin];
    const labelOk = pairTextOk(pick.label, logins, false);
    const whyOk = pairTextOk(pick.whyTalk, logins, true);
    if (labelOk && whyOk) return pick;
    const stub = stubPickTwins(me, [other])[0];
    return {
      ...pick,
      label: labelOk ? pick.label : (stub?.label ?? pick.label),
      whyTalk: whyOk ? pick.whyTalk : (stub?.whyTalk ?? pick.whyTalk),
    };
  });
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
