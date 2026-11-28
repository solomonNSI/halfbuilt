import {
  STALLED_AFTER_DAYS,
  type RepoFacts,
  type ReviewerOutput,
  ReviewerOutput as ReviewerOutputSchema,
} from "@halfbuilt/shared";
import type { Stage, Verdict } from "@halfbuilt/shared";
import { headings, isTemplateHeading, limitWords } from "./text";

const RECENT_PUSH_DAYS = 30;
const ONE_LINER_WORDS = 14;

export function daysSince(iso: string | null, now = Date.now()): number | null {
  if (!iso) return null;
  const parsed = Date.parse(iso);
  if (Number.isNaN(parsed)) return null;
  const days = Math.floor((now - parsed) / 86_400_000);
  return days < 0 ? 0 : days;
}

export function isEmptyFacts(facts: RepoFacts): boolean {
  return !(facts.readme ?? "").trim() && !(facts.description ?? "").trim();
}

/** Stock create-next-app / Vite / CRA READMEs, not a repo that merely mentions them. */
export function isBoilerplateReadme(readme: string, title: string): boolean {
  const text = readme.trim();
  if (!text || text.length > 6000) return false;
  const next = /create-next-app/i.test(text) && /bootstrapped with|getting started/i.test(text);
  const vite =
    /this template provides a minimal setup to get .+ working in vite/i.test(text) ||
    /this template should help get you started developing with vue/i.test(text);
  const cra = /bootstrapped with\s+\[?\s*create react app\s*\]?/i.test(text);
  if (!next && !vite && !cra) return false;
  return headings(text).every((heading) => isTemplateHeading(heading, title));
}

export function canBeShipped(facts: RepoFacts, percentBuilt: number, now = Date.now()): boolean {
  const days = daysSince(facts.pushedAt, now);
  return Boolean(facts.homepageUrl) && days !== null && days <= RECENT_PUSH_DAYS && percentBuilt >= 80;
}

function assertNever(value: never): never {
  throw new Error(`Unhandled review variant: ${String(value)}`);
}

export function fallbackOneLiner(verdict: Verdict, stage: Stage, days: number | null): string {
  switch (verdict) {
    case "empty":
      return "Empty repo with nothing to finish";
    case "boilerplate":
      return "Stock starter template, not a product yet";
    case "real":
      break;
    default:
      return assertNever(verdict);
  }
  switch (stage) {
    case "stalled":
      return limitWords(`Stalled project, quiet for ${days ?? STALLED_AFTER_DAYS} days`, ONE_LINER_WORDS);
    case "shipped":
      return "Looks shipped and already live";
    case "mvp":
      return "Real start, still not finished";
    case "idea":
      return "Early idea with little built yet";
    default:
      return assertNever(stage);
  }
}

/** Fact rules win over the model: empty, boilerplate, stalled, and shipped permission. */
export function applyFactRules(
  facts: RepoFacts,
  review: ReviewerOutput,
  now = Date.now(),
  opts?: { deep?: boolean },
): ReviewerOutput {
  const days = daysSince(facts.pushedAt, now);
  let verdict = review.verdict;
  let stage = review.stage;
  let percentBuilt = review.percentBuilt;
  let halfbuiltScore = review.halfbuiltScore;
  let lookingFor = review.lookingFor;
  let whyItDied = review.whyItDied.trim();
  let oneLiner = opts?.deep ? review.oneLiner.trim() : limitWords(review.oneLiner, ONE_LINER_WORDS);
  let purpose = review.purpose.trim();

  if (isEmptyFacts(facts)) {
    verdict = "empty";
    percentBuilt = Math.min(percentBuilt, 10);
    halfbuiltScore = Math.min(halfbuiltScore, 12);
    lookingFor = "none";
  } else if (isBoilerplateReadme(facts.readme ?? "", facts.title)) {
    verdict = "boilerplate";
    percentBuilt = Math.min(percentBuilt, 20);
    halfbuiltScore = Math.min(halfbuiltScore, 15);
    lookingFor = "none";
  }

  if (days !== null && days >= STALLED_AFTER_DAYS) {
    stage = "stalled";
    const alreadyMentionsGap = /no push in \d+ days/i.test(whyItDied) || new RegExp(`\\b${days} days\\b`, "i").test(whyItDied);
    if (!alreadyMentionsGap) {
      whyItDied = `No push in ${days} days. ${whyItDied}`.trim();
    }
  } else if (stage === "shipped" && !canBeShipped(facts, percentBuilt, now)) {
    stage = percentBuilt >= 45 ? "mvp" : "idea";
  }

  if (stage === "shipped") {
    halfbuiltScore = Math.min(halfbuiltScore, 25);
    lookingFor = "none";
  }
  if (verdict !== "real") lookingFor = "none";
  if (!purpose) purpose = `${facts.title} does not say what it is for.`;
  if (!oneLiner) oneLiner = fallbackOneLiner(verdict, stage, days);
  if (!whyItDied) whyItDied = "The repo went quiet before anyone could finish it.";

  return ReviewerOutputSchema.parse({
    ...review,
    verdict,
    stage,
    percentBuilt,
    halfbuiltScore,
    lookingFor,
    whyItDied,
    oneLiner,
    purpose,
  });
}
