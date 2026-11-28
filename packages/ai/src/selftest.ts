import type { RepoFacts } from "@halfbuilt/shared";
import { embedText, isStubMode, pickTwins, reviewRepo, reviewerStatus, type TwinCandidate } from "./index";

const DAY = 86_400_000;

function isoDaysAgo(days: number): string {
  return new Date(Date.now() - days * DAY).toISOString();
}

const stalled: RepoFacts = {
  repoFullName: "ada/voice-notes",
  title: "voice-notes",
  description: "WhatsApp bot that transcribes voice notes into a searchable log.",
  readme: `# Voice notes

A WhatsApp bot that turns voice notes into text you can search later. The webhook accepts audio, the transcript lands in a folder, and search is only half done.

## What works

Inbound WhatsApp voice notes hit a webhook and transcripts are saved as text.

## What does not

Search across transcripts, and a tiny inbox so you can read them without opening the repo.
`,
  language: "TypeScript",
  topics: ["whatsapp", "transcription"],
  stars: 3,
  openIssues: 2,
  pushedAt: isoDaysAgo(143),
  createdAt: isoDaysAgo(220),
  commits90d: 0,
  homepageUrl: null,
};

const mvp: RepoFacts = {
  repoFullName: "kai/lane-queue",
  title: "lane-queue",
  description: "A local queue for pairing people who are stuck on the same side project.",
  readme: `# Lane queue

Lane queue matches two builders who are stuck on the same kind of unfinished project and gives them a shared checklist.

## Status

The match list renders locally. There is no account system and no public deploy yet. Invites are copied by hand.

## Next

Ship one shared board and stop adding lanes.
`,
  language: "TypeScript",
  topics: ["matching", "builders"],
  stars: 2,
  openIssues: 1,
  pushedAt: isoDaysAgo(10),
  createdAt: isoDaysAgo(40),
  commits90d: 6,
  homepageUrl: null,
};

const boilerplate: RepoFacts = {
  repoFullName: "ada/empty-next",
  title: "empty-next",
  description: "Trying something with Next.",
  readme: `This is a [Next.js](https://nextjs.org) project bootstrapped with [\`create-next-app\`](https://nextjs.org/docs/app/api-reference/cli/create-next-app).

## Getting Started

First, run the development server.

Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

## Learn More

To learn more about Next.js, take a look at the following resources.

## Deploy on Vercel

The easiest way to deploy your Next.js app is to use the Vercel Platform.
`,
  language: "TypeScript",
  topics: ["nextjs"],
  stars: 0,
  openIssues: 0,
  pushedAt: isoDaysAgo(4),
  createdAt: isoDaysAgo(4),
  commits90d: 1,
  homepageUrl: null,
};

const me: TwinCandidate = {
  projectId: "00000000-0000-4000-8000-000000000001",
  ownerLogin: "ada",
  title: "voice-notes",
  purpose: "A WhatsApp bot that turns voice notes into searchable text.",
  tags: ["whatsapp", "transcription", "voice"],
  stack: ["TypeScript"],
};

const candidates: TwinCandidate[] = [
  {
    projectId: "00000000-0000-4000-8000-000000000002",
    ownerLogin: "noah",
    title: "whisper-inbox",
    purpose: "An abandoned WhatsApp bot that files voice notes into an inbox.",
    tags: ["whatsapp", "voice", "inbox"],
    stack: ["TypeScript", "Node.js"],
  },
  {
    projectId: "00000000-0000-4000-8000-000000000003",
    ownerLogin: "mia",
    title: "tape-log",
    purpose: "A transcription desk for long voice memos that never shipped search.",
    tags: ["transcription", "voice", "memos"],
    stack: ["Python"],
  },
  {
    projectId: "00000000-0000-4000-8000-000000000004",
    ownerLogin: "leo",
    title: "rook-endgame",
    purpose: "A Rust chess endgame trainer with a tiny opening book.",
    tags: ["chess", "endgame"],
    stack: ["Rust"],
  },
];

function words(text: string): number {
  return text.trim().split(/\s+/).filter(Boolean).length;
}

function check(condition: boolean, message: string): void {
  if (!condition) throw new Error(message);
}

const started = Date.now();
const stalledStarted = Date.now();
const stalledReview = await reviewRepo(stalled);
const stalledMs = Date.now() - stalledStarted;

const mvpStarted = Date.now();
const mvpReview = await reviewRepo(mvp);
const mvpMs = Date.now() - mvpStarted;

const boilerplateStarted = Date.now();
const boilerplateReview = await reviewRepo(boilerplate);
const boilerplateMs = Date.now() - boilerplateStarted;

let deterministic = true;
if (isStubMode() || reviewerStatus().breakerOpenUntil) {
  const again = await reviewRepo(stalled);
  deterministic = JSON.stringify(again.review) === JSON.stringify(stalledReview.review);
}

const twinStarted = Date.now();
const twins = await pickTwins(me, candidates);
const twinMs = Date.now() - twinStarted;

const embedStarted = Date.now();
const embedding = await embedText(`${stalledReview.review.purpose} ${stalledReview.review.tags.join(" ")}`);
const embedMs = Date.now() - embedStarted;
const totalMs = Date.now() - started;

const report = {
  mode: isStubMode() ? "stub" : "openai",
  status: reviewerStatus(),
  totalMs,
  deterministic,
  calls: {
    stalled: { ms: stalledMs, source: stalledReview.source, review: stalledReview.review },
    mvp: { ms: mvpMs, source: mvpReview.source, review: mvpReview.review },
    boilerplate: { ms: boilerplateMs, source: boilerplateReview.source, review: boilerplateReview.review },
    twins: { ms: twinMs, source: twins.source, picks: twins.picks },
    embed: { ms: embedMs, dimensions: embedding?.length ?? null },
  },
};

console.log(JSON.stringify(report, null, 2));

check(stalledReview.review.stage === "stalled", "stalled repo was not staged stalled");
check(stalledReview.review.verdict === "real", "stalled repo was not real");
check(stalledReview.review.percentBuilt >= 30 && stalledReview.review.percentBuilt <= 80, "stalled percentBuilt out of range");
check(stalledReview.review.halfbuiltScore >= 60, "stalled halfbuiltScore should be high");
check(/no push in \d+ days/i.test(stalledReview.review.whyItDied), "whyItDied missing silence fact");
check(words(stalledReview.review.oneLiner) <= 14, "oneLiner over 14 words");
check(stalledReview.review.missingToFinish.length <= 3, "missingToFinish too long");
check(stalledReview.review.finishingPlan.length <= 5, "finishingPlan too long");
check(mvpReview.review.verdict === "real", "mvp repo was not real");
check(mvpReview.review.stage === "mvp" || mvpReview.review.stage === "shipped", "mvp repo stage unexpected");
check(boilerplateReview.review.verdict === "boilerplate", "template README was not boilerplate");
check(boilerplateReview.review.halfbuiltScore <= 20, "boilerplate score should be low");
check(boilerplateReview.source === "stub", "boilerplate should skip the model");
check(deterministic, "stub review was not deterministic");
check(twins.picks.length >= 1 && twins.picks.length <= 3, "expected 1-3 twins");
const allowed = new Set(candidates.map((candidate) => candidate.projectId));
for (const pick of twins.picks) {
  check(allowed.has(pick.projectId), `twin id not in candidates: ${pick.projectId}`);
  check(words(pick.label) <= 6, `twin label over 6 words: ${pick.label}`);
  check(pick.score >= 0 && pick.score <= 1, "twin score out of range");
}
if (twins.source === "stub") {
  check(twins.picks.length >= 2, "stub should keep two overlapping twins");
  check(
    twins.picks.every((pick) => pick.projectId !== "00000000-0000-4000-8000-000000000004"),
    "stub picked the unrelated chess project",
  );
}
check(embedding === null || embedding.length === 1536, "embedding dimensions");
if (isStubMode()) check(embedding === null, "stub mode should not embed");
if (!isStubMode() && stalledReview.source === "stub" && mvpReview.source === "stub") {
  check(reviewerStatus().breakerOpenUntil !== null, "quota fallback did not open the breaker");
  check(totalMs < 3000, `quota fallback too slow: ${totalMs}ms`);
  check(embedding === null, "quota path should skip embeddings");
}

console.log(`selftest ok in ${totalMs}ms`);
