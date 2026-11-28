import {
  STALLED_AFTER_DAYS,
  type LookingFor,
  type RepoFacts,
  type ReviewerOutput,
  type Stage,
  type Verdict,
} from "@halfbuilt/shared";
import { applyFactRules, canBeShipped, daysSince, isBoilerplateReadme, isEmptyFacts } from "./rules";
import {
  GENERIC_TAG,
  clampInt,
  firstSentence,
  headings,
  isTemplateHeading,
  limitWords,
  scrub,
  tokenize,
  uniqueStrings,
} from "./text";

const ONE_LINER_WORDS = 14;

const FRAMEWORKS: ReadonlyArray<{ pattern: RegExp; name: string }> = [
  { pattern: /\bnext\.?js\b|\bnextjs\b/i, name: "Next.js" },
  { pattern: /\breact native\b/i, name: "React Native" },
  { pattern: /\breact\b/i, name: "React" },
  { pattern: /\bexpress\b/i, name: "Express" },
  { pattern: /\bfastapi\b/i, name: "FastAPI" },
  { pattern: /\bdjango\b/i, name: "Django" },
  { pattern: /\bflutter\b/i, name: "Flutter" },
  { pattern: /\bswiftui\b|\bswift\b/i, name: "Swift" },
  { pattern: /\brust\b/i, name: "Rust" },
  { pattern: /\btauri\b/i, name: "Tauri" },
  { pattern: /\bsupabase\b/i, name: "Supabase" },
  { pattern: /\bpostgres(?:ql)?\b/i, name: "Postgres" },
  { pattern: /\bopenai\b/i, name: "OpenAI" },
  { pattern: /\blangchain\b/i, name: "LangChain" },
  { pattern: /\bvue\b/i, name: "Vue" },
  { pattern: /\bsvelte\b/i, name: "Svelte" },
  { pattern: /\bangular\b/i, name: "Angular" },
  { pattern: /\bprisma\b/i, name: "Prisma" },
  { pattern: /\bredis\b/i, name: "Redis" },
  { pattern: /\btailwind(?:css)?\b/i, name: "Tailwind" },
  { pattern: /\bflask\b/i, name: "Flask" },
  { pattern: /\brails\b/i, name: "Rails" },
  { pattern: /\bhono\b/i, name: "Hono" },
  { pattern: /\btrpc\b/i, name: "tRPC" },
  { pattern: /\bgraphql\b/i, name: "GraphQL" },
  { pattern: /\bmongodb\b/i, name: "MongoDB" },
  { pattern: /\bfirebase\b/i, name: "Firebase" },
  { pattern: /\bdocker\b/i, name: "Docker" },
  { pattern: /\belectron\b/i, name: "Electron" },
  { pattern: /\bkotlin\b/i, name: "Kotlin" },
  { pattern: /\bnode\.?js\b|\bnodejs\b/i, name: "Node.js" },
];

function languageLabel(language: string | null): string | null {
  if (!language?.trim()) return null;
  const known: Record<string, string> = {
    typescript: "TypeScript",
    javascript: "JavaScript",
    python: "Python",
    rust: "Rust",
    go: "Go",
    golang: "Go",
    swift: "Swift",
    kotlin: "Kotlin",
    ruby: "Ruby",
    java: "Java",
    dart: "Dart",
  };
  return known[language.trim().toLowerCase()] ?? language.trim();
}

function addWeighted(bag: Map<string, number>, text: string, weight: number, central: ReadonlySet<string>): void {
  for (const token of tokenize(text)) {
    if (GENERIC_TAG.has(token) && !central.has(token)) continue;
    bag.set(token, (bag.get(token) ?? 0) + weight);
  }
}

function tagsFor(facts: RepoFacts): string[] {
  const central = new Set(tokenize(`${facts.title} ${facts.topics.join(" ")}`));
  const bag = new Map<string, number>();
  for (const heading of headings(facts.readme ?? "")) {
    if (isTemplateHeading(heading, facts.title)) continue;
    addWeighted(bag, heading, 3, central);
  }
  addWeighted(bag, facts.description ?? "", 2, central);
  addWeighted(bag, facts.topics.join(" "), 4, central);
  addWeighted(bag, facts.title, 2, central);
  addWeighted(bag, facts.language ?? "", 1, central);

  const ranked = [...bag.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  const specific = ranked.filter(([token]) => !GENERIC_TAG.has(token));
  const chosen = (specific.length >= 3 ? specific : ranked).slice(0, 5);
  return chosen.map(([token]) => token);
}

function stackFor(facts: RepoFacts): string[] {
  const blob = `${facts.readme ?? ""}\n${facts.description ?? ""}\n${facts.topics.join(" ")}\n${facts.language ?? ""}`;
  const found: string[] = [];
  const language = languageLabel(facts.language);
  if (language) found.push(language);
  for (const framework of FRAMEWORKS) {
    if (framework.pattern.test(blob)) found.push(framework.name);
  }
  return uniqueStrings(found, 8);
}

function purposeFor(facts: RepoFacts): string {
  const fromReadme = firstSentence(facts.readme ?? "");
  if (fromReadme) return fromReadme;
  const fromDescription = firstSentence(facts.description ?? "") || scrub(facts.description ?? "");
  if (fromDescription) return fromDescription.split(/(?<=[.!?])\s+/)[0] ?? fromDescription;
  const language = facts.language?.trim();
  return language
    ? `${facts.title} is a ${language} project with no written purpose.`
    : `${facts.title} has no written purpose.`;
}

function estimatePercent(facts: RepoFacts, verdict: Verdict): number {
  if (verdict === "empty") return 4;
  if (verdict === "boilerplate") return 12;
  const readmeLen = (facts.readme ?? "").trim().length;
  let score = 12;
  if (readmeLen > 180) score += 8;
  if (readmeLen > 600) score += 10;
  if (readmeLen > 1500) score += 8;
  if (readmeLen > 3000) score += 6;
  if ((facts.description ?? "").trim().length > 40) score += 6;
  score += Math.min(18, facts.commits90d * 2);
  score += Math.min(12, facts.stars * 2);
  if (facts.homepageUrl) score += 14;
  if (facts.openIssues > 0) score += 4;
  if (facts.topics.length >= 2) score += 4;
  const days = daysSince(facts.pushedAt);
  if (days !== null && days <= 30) score += 6;
  return clampInt(score, 0, 100);
}

function stageFor(facts: RepoFacts, verdict: Verdict, percentBuilt: number): Stage {
  const days = daysSince(facts.pushedAt);
  if (days !== null && days >= STALLED_AFTER_DAYS) return "stalled";
  if (verdict !== "real") return "idea";
  if (canBeShipped(facts, percentBuilt)) return "shipped";
  if (percentBuilt >= 45 || facts.commits90d >= 8) return "mvp";
  return "idea";
}

function scoreHalfbuilt(verdict: Verdict, stage: Stage, percentBuilt: number): number {
  if (verdict === "empty") return 6;
  if (verdict === "boilerplate") return 10;
  switch (stage) {
    case "shipped":
      return 14;
    case "idea":
      return clampInt(18 + Math.round(percentBuilt / 5), 0, 45);
    case "mvp":
    case "stalled":
      if (percentBuilt >= 30 && percentBuilt <= 80) {
        return clampInt(92 - Math.abs(percentBuilt - 55), 70, 98);
      }
      if (percentBuilt < 30) return clampInt(35 + percentBuilt, 0, 69);
      return clampInt(70 - (percentBuilt - 80), 15, 70);
    default: {
      const unreachable: never = stage;
      return unreachable;
    }
  }
}

function lookingFor(verdict: Verdict, stage: Stage, percentBuilt: number): LookingFor {
  if (verdict !== "real" || stage === "shipped") return "none";
  if (stage === "stalled" && percentBuilt >= 30 && percentBuilt <= 80) return "finisher";
  return "collab";
}

function silence(days: number | null): string {
  if (days === null) return "No push date is recorded.";
  if (days >= STALLED_AFTER_DAYS) return `No push in ${days} days.`;
  if (days === 0) return "It was pushed today.";
  if (days === 1) return "Last push was 1 day ago.";
  return `Last push was ${days} days ago.`;
}

function focusOf(tags: string[], language: string | null): string {
  return tags[0] ?? language?.trim().toLowerCase() ?? "core";
}

function capitalize(word: string): string {
  if (!word) return word;
  return word.charAt(0).toUpperCase() + word.slice(1);
}

function oneLinerFor(verdict: Verdict, stage: Stage, focus: string, days: number | null): string {
  if (verdict === "empty") return "Empty repo with nothing to finish";
  if (verdict === "boilerplate") return "Stock starter template, not a product yet";
  switch (stage) {
    case "stalled":
      return limitWords(`Stalled ${focus} project, quiet for ${days ?? STALLED_AFTER_DAYS} days`, ONE_LINER_WORDS);
    case "shipped":
      return limitWords(`${capitalize(focus)} looks shipped and already live`, ONE_LINER_WORDS);
    case "mvp":
      return limitWords(`Real ${focus} project, still not finished`, ONE_LINER_WORDS);
    case "idea":
      return limitWords(`Early ${focus} idea with little built yet`, ONE_LINER_WORDS);
    default: {
      const unreachable: never = stage;
      return unreachable;
    }
  }
}

function whyItDied(facts: RepoFacts, verdict: Verdict, stage: Stage, days: number | null): string {
  const quiet = silence(days);
  if (verdict === "empty") {
    return "The repo has no README and no description, so there was never a project to finish.";
  }
  if (verdict === "boilerplate") {
    return `${quiet} The README is still the framework starter, so a product never replaced the template.`;
  }
  switch (stage) {
    case "stalled": {
      const audience =
        facts.stars === 0
          ? "No stars, so nothing pulled the author back."
          : `${facts.stars} star${facts.stars === 1 ? "" : "s"} never became a shipping cadence.`;
      const recent =
        facts.commits90d === 0
          ? "Zero commits in the last 90 days."
          : `Only ${facts.commits90d} commit${facts.commits90d === 1 ? "" : "s"} in the last 90 days.`;
      return `${quiet} ${audience} ${recent}`;
    }
    case "mvp":
      return facts.homepageUrl
        ? `${quiet} The core path exists, but a stranger still cannot finish a job on the homepage.`
        : `${quiet} The core path exists, but there is still no public URL and the last mile was left for later.`;
    case "idea":
      return `${quiet} The README describes an idea more than a product someone else can run.`;
    case "shipped":
      return `${quiet} A homepage is up and the repo moved recently, so this one shipped. The risk now is neglect.`;
    default: {
      const unreachable: never = stage;
      return unreachable;
    }
  }
}

function missingToFinish(facts: RepoFacts, verdict: Verdict, stage: Stage, focus: string): string[] {
  if (verdict === "empty") {
    return [
      "Write one sentence on who it is for",
      "Commit a minimal prototype",
      "Add a README a stranger can follow",
    ];
  }
  if (verdict === "boilerplate") {
    return [
      "Replace the starter page with the actual product",
      "Name the user and the one job the product does",
      "Delete unused template routes",
    ];
  }
  switch (stage) {
    case "stalled":
      return [
        `Cut scope to one ${focus} flow and delete the rest`,
        facts.homepageUrl ? "Make the homepage load for a stranger" : "Put one public demo URL on the repo",
        facts.openIssues > 0 ? "Close the oldest open issue or write down why it can wait" : "Add a 5-minute setup so someone else can run it",
      ];
    case "mvp":
      return [
        `Ship a demo URL for the ${focus} path`,
        "Fix the first dead end a new user hits",
        "Write the finish line into the README",
      ];
    case "idea":
      return [
        `Build the smallest ${focus} slice that does one job`,
        "Show it to one person who has the problem",
        "Drop everything that is not that slice",
      ];
    case "shipped":
      return [
        "Note what 'done' means so it does not rot",
        "Document how to run the live path",
        "Decide who answers the next bug",
      ];
    default: {
      const unreachable: never = stage;
      return unreachable;
    }
  }
}

function finishingPlan(facts: RepoFacts, verdict: Verdict, stage: Stage, focus: string): string[] {
  if (verdict === "empty") {
    return [
      "Day 1: Write the user and the one job in a README.",
      `Days 2-4: Commit the smallest ${focus} prototype.`,
      "Days 5-7: Make it run from a clean clone.",
      "Days 8-10: Remove anything that is not that job.",
      "Days 11-14: Ask one person to try the clone.",
    ];
  }
  if (verdict === "boilerplate") {
    return [
      "Day 1: Delete the starter copy and name the real user.",
      "Days 2-4: Replace the template page with one real screen.",
      "Days 5-7: Remove unused routes and sample data.",
      "Days 8-10: Deploy that single screen.",
      "Days 11-14: Watch one stranger use it and fix that path only.",
    ];
  }
  const deploy = facts.homepageUrl
    ? "Days 5-7: Make the existing homepage match the local path."
    : "Days 5-7: Deploy one public URL and link it from the repo.";
  switch (stage) {
    case "stalled":
    case "mvp":
    case "idea":
      return [
        `Day 1: Keep only the ${focus} path and write it at the top of the README.`,
        "Days 2-4: Make that path work locally with one happy input.",
        deploy,
        "Days 8-10: Cover the empty state and the one error a new user hits.",
        "Days 11-14: Hand it to one person and fix only what they trip on.",
      ];
    case "shipped":
      return [
        "Day 1: Click through the live path and list what is actually broken.",
        "Days 2-4: Fix the one break a returning user would hit.",
        "Days 5-7: Write a short runbook for the next person.",
        "Days 8-10: Add a visible way to report a bug.",
        "Days 11-14: Ship that fix and stop.",
      ];
    default: {
      const unreachable: never = stage;
      return unreachable;
    }
  }
}

function otherHalf(verdict: Verdict, stage: Stage, focus: string): string {
  if (verdict === "empty") return "Someone who already has the problem and can write the first real page.";
  if (verdict === "boilerplate") return "A builder with a specific user, not another copy of the starter template.";
  switch (stage) {
    case "stalled":
      return `A finisher who will ship the ${focus} slice in two weeks and refuse new scope.`;
    case "mvp":
      return `A collaborator who will finish the ${focus} path and refuse new scope.`;
    case "idea":
      return `Someone who has the ${focus} problem and can build the first thin version with you.`;
    case "shipped":
      return `A maintainer who will keep the live ${focus} project from rotting, not a cofounder.`;
    default: {
      const unreachable: never = stage;
      return unreachable;
    }
  }
}

function verdictFor(facts: RepoFacts): Verdict {
  if (isEmptyFacts(facts)) return "empty";
  if (isBoilerplateReadme(facts.readme ?? "", facts.title)) return "boilerplate";
  return "real";
}

/** Deterministic review. Same facts produce the same text. */
export function stubReview(facts: RepoFacts): ReviewerOutput {
  const verdict = verdictFor(facts);
  const stack = stackFor(facts);
  const tags =
    verdict === "boilerplate"
      ? uniqueStrings(
          ["template", ...stack.map((name) => name.toLowerCase().replace(/[^a-z0-9+]/g, ""))],
          5,
        )
      : tagsFor(facts);
  const focus = verdict === "real" ? focusOf(tags, facts.language) : "product";
  const percentBuilt = estimatePercent(facts, verdict);
  const stage = stageFor(facts, verdict, percentBuilt);
  const days = daysSince(facts.pushedAt);
  const draft: ReviewerOutput = {
    verdict,
    purpose: purposeFor(facts),
    oneLiner: oneLinerFor(verdict, stage, focus, days),
    stage,
    percentBuilt,
    tags,
    stack,
    missingToFinish: missingToFinish(facts, verdict, stage, focus),
    whyItDied: whyItDied(facts, verdict, stage, days),
    finishingPlan: finishingPlan(facts, verdict, stage, focus),
    otherHalf: otherHalf(verdict, stage, focus),
    lookingFor: lookingFor(verdict, stage, percentBuilt),
    halfbuiltScore: scoreHalfbuilt(verdict, stage, percentBuilt),
  };
  return applyFactRules(facts, draft);
}
