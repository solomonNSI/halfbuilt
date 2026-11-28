import type { RepoFacts } from "@halfbuilt/shared";
import { embedText, isStubMode, meetupPrompt, pickTwins, reviewModel, reviewRepo, reviewerStatus, type MeetupSide, type TwinCandidate } from "./index";
import { meetupFallback } from "./meetup";
import { pairTextOk } from "./text";
import { stubPickTwins } from "./twins";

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

const labelPairs: Array<{ name: string; left: TwinCandidate; right: TwinCandidate }> = [
  {
    name: "dao-wallet",
    left: {
      projectId: "00000000-0000-4000-8000-000000000011",
      ownerLogin: "ada",
      title: "grant-dao",
      purpose: "A crypto DAO for public goods grants.",
      tags: ["dao", "ethereum"],
      stack: ["Solidity"],
      stage: "stalled",
      pushedAt: "2022-03-01T00:00:00.000Z",
    },
    right: {
      projectId: "00000000-0000-4000-8000-000000000012",
      ownerLogin: "noah",
      title: "pocket-wallet",
      purpose: "A web3 wallet for small NFT collections.",
      tags: ["wallet", "web3"],
      stack: ["TypeScript"],
      stage: "stalled",
      pushedAt: "2022-06-01T00:00:00.000Z",
    },
  },
  {
    name: "recommenders",
    left: {
      projectId: "00000000-0000-4000-8000-000000000013",
      ownerLogin: "mia",
      title: "film-picker",
      purpose: "Recommends films from a short watch history.",
      tags: ["recommender", "films"],
      stack: ["Python"],
      stage: "mvp",
    },
    right: {
      projectId: "00000000-0000-4000-8000-000000000014",
      ownerLogin: "leo",
      title: "shelf-rank",
      purpose: "A book recommender that ranks what to read next.",
      tags: ["recommender", "books"],
      stack: ["Python"],
      stage: "mvp",
    },
  },
  {
    name: "messaging",
    left: {
      projectId: "00000000-0000-4000-8000-000000000015",
      ownerLogin: "ada",
      title: "ping-sms",
      purpose: "Sends a reminder SMS when a task is due.",
      tags: ["reminder", "sms"],
      stack: ["TypeScript"],
      stage: "stalled",
    },
    right: {
      projectId: "00000000-0000-4000-8000-000000000016",
      ownerLogin: "noah",
      title: "hello-wa",
      purpose: "A WhatsApp bot that nags you about open loops.",
      tags: ["whatsapp", "bot"],
      stack: ["Node.js"],
      stage: "stalled",
    },
  },
  {
    name: "hooks",
    left: {
      projectId: "00000000-0000-4000-8000-000000000017",
      ownerLogin: "mia",
      title: "use-debounce",
      purpose: "React hooks for debounced state.",
      tags: ["react", "hooks"],
      stack: ["TypeScript"],
      stage: "mvp",
    },
    right: {
      projectId: "00000000-0000-4000-8000-000000000018",
      ownerLogin: "leo",
      title: "use-hover",
      purpose: "A collection of React hooks for hover and focus.",
      tags: ["react", "hooks"],
      stack: ["TypeScript"],
      stage: "mvp",
    },
  },
  {
    name: "games",
    left: {
      projectId: "00000000-0000-4000-8000-000000000019",
      ownerLogin: "ada",
      title: "dungeon-py",
      purpose: "A Python roguelike game with a half-built map.",
      tags: ["game"],
      stack: ["Python"],
      stage: "stalled",
    },
    right: {
      projectId: "00000000-0000-4000-8000-00000000001a",
      ownerLogin: "noah",
      title: "dungeon-js",
      purpose: "A JavaScript puzzle game that never shipped.",
      tags: ["game"],
      stack: ["JavaScript"],
      stage: "stalled",
    },
  },
  {
    name: "era",
    left: {
      projectId: "00000000-0000-4000-8000-00000000001b",
      ownerLogin: "mia",
      title: "ledger",
      purpose: "Personal accounting spreadsheet.",
      tags: [],
      stack: ["Ruby"],
      stage: "stalled",
      pushedAt: "2021-04-01T00:00:00.000Z",
    },
    right: {
      projectId: "00000000-0000-4000-8000-00000000001c",
      ownerLogin: "leo",
      title: "pantry",
      purpose: "Kitchen inventory list.",
      tags: [],
      stack: ["Go"],
      stage: "stalled",
      pushedAt: "2021-08-01T00:00:00.000Z",
    },
  },
];

function words(text: string): number {
  return text.trim().split(/\s+/).filter(Boolean).length;
}

function check(condition: boolean, message: string): void {
  if (!condition) throw new Error(message);
}

const mayaSide: MeetupSide = {
  login: "maya",
  title: "receipt-scan",
  purpose: "Turns receipt photos into structured expenses.",
  whatWorks: "turn a receipt photo into structured expenses",
  stoppedAt: "no dashboard yet",
  tags: ["receipts", "expenses"],
  stack: ["TypeScript"],
};
const denizSide: MeetupSide = {
  login: "deniz",
  title: "freelancer-board",
  purpose: "A freelancer dashboard for invoices.",
  whatWorks: "a freelancer dashboard",
  stoppedAt: "still types in every receipt",
  tags: ["dashboard", "invoices"],
  stack: ["TypeScript"],
};

function assertNamed(text: string, logins: string[], requireLogin: boolean): void {
  check(pairTextOk(text, logins, requireLogin), `invented name in: ${text}`);
  for (const banned of ["maya", "deniz"]) {
    if (logins.some((login) => login.toLowerCase() === banned)) continue;
    check(!new RegExp(`\\b${banned}\\b`, "i").test(text), `example name leaked: ${text}`);
  }
}

if (!isStubMode()) {
  const model = reviewModel();
  const livePairs: Array<{ name: string; a: TwinCandidate; b: TwinCandidate }> = [
    {
      name: "receipts",
      a: {
        projectId: "00000000-0000-4000-8000-000000000031",
        ownerLogin: "ada",
        title: "receipt-scan",
        purpose: "Turns receipt photos into structured expenses.",
        tags: ["receipts"],
        stack: ["TypeScript"],
        whatWorks: "turn a receipt photo into structured expenses",
        stoppedAt: "no dashboard yet",
      },
      b: {
        projectId: "00000000-0000-4000-8000-000000000032",
        ownerLogin: "noah",
        title: "invoice-board",
        purpose: "A freelancer dashboard for invoices.",
        tags: ["dashboard"],
        stack: ["TypeScript"],
        whatWorks: "a freelancer dashboard",
        stoppedAt: "still types in every receipt",
      },
    },
    {
      name: "recommenders",
      a: {
        projectId: "00000000-0000-4000-8000-000000000033",
        ownerLogin: "mia",
        title: "film-picker",
        purpose: "Recommends films from a short watch history.",
        tags: ["recommender", "films"],
        stack: ["Python"],
        whatWorks: "rank films from a watch history",
        stoppedAt: "no book support",
      },
      b: {
        projectId: "00000000-0000-4000-8000-000000000034",
        ownerLogin: "leo",
        title: "shelf-rank",
        purpose: "A book recommender that ranks what to read next.",
        tags: ["recommender", "books"],
        stack: ["Python"],
        whatWorks: "rank books on a shelf",
        stoppedAt: "still types every film by hand",
      },
    },
    {
      name: "backdrops",
      a: {
        projectId: "00000000-0000-4000-8000-000000000035",
        ownerLogin: "kentcdodds",
        title: "canvas-loops",
        purpose: "Procedural canvases for retro animated backdrops.",
        tags: ["canvas", "animation"],
        stack: ["TypeScript"],
        whatWorks: "turn procedural canvases into retro animated backdrops",
        stoppedAt: "no player yet",
      },
      b: {
        projectId: "00000000-0000-4000-8000-000000000036",
        ownerLogin: "sloan",
        title: "backdrop-player",
        purpose: "A player for hand-drawn game backdrops.",
        tags: ["canvas", "animation"],
        stack: ["TypeScript"],
        whatWorks: "play a backdrop loop",
        stoppedAt: "still draws every backdrop by hand",
      },
    },
  ];
  const startedAt = Date.now();
  const live: Array<{ pair: string; source: string; label: string; whyTalk: string }> = [];
  for (const pair of livePairs) {
    const twins = await pickTwins(pair.a, [pair.b]);
    const pick = twins.picks[0];
    check(twins.source === "openai", `${pair.name} twins fell back to stub`);
    check(pick !== undefined, `${pair.name} missing pick`);
    if (!pick) continue;
    assertNamed(pick.whyTalk, [pair.a.ownerLogin, pair.b.ownerLogin], true);
    assertNamed(pick.label, [pair.a.ownerLogin, pair.b.ownerLogin], false);
    live.push({ pair: pair.name, source: twins.source, label: pick.label, whyTalk: pick.whyTalk });
  }
  const meetup = await meetupPrompt(
    {
      login: livePairs[0]?.a.ownerLogin ?? "ada",
      title: livePairs[0]?.a.title ?? "",
      purpose: livePairs[0]?.a.purpose ?? null,
      whatWorks: livePairs[0]?.a.whatWorks ?? null,
      stoppedAt: livePairs[0]?.a.stoppedAt ?? null,
      tags: livePairs[0]?.a.tags ?? [],
      stack: livePairs[0]?.a.stack ?? [],
    },
    {
      login: livePairs[0]?.b.ownerLogin ?? "noah",
      title: livePairs[0]?.b.title ?? "",
      purpose: livePairs[0]?.b.purpose ?? null,
      whatWorks: livePairs[0]?.b.whatWorks ?? null,
      stoppedAt: livePairs[0]?.b.stoppedAt ?? null,
      tags: livePairs[0]?.b.tags ?? [],
      stack: livePairs[0]?.b.stack ?? [],
    },
  );
  check(meetup.source === "openai", "meetup fell back to stub");
  check(words(meetup.prompt) <= 40, `meetup prompt over 40 words: ${meetup.prompt}`);
  assertNamed(meetup.prompt, ["ada", "noah"], true);
  const ms = Date.now() - startedAt;
  console.log(JSON.stringify({ model, ms, live, prompt: meetup.prompt }, null, 2));
  console.log(`names ok in ${ms}ms model ${model}`);
} else {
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

const pairLabels = labelPairs.map((pair) => {
  const picks = stubPickTwins(pair.left, [pair.right]);
  const again = stubPickTwins(pair.left, [pair.right]);
  const label = picks[0]?.label ?? "";
  check(label.length > 0, `${pair.name} missing label`);
  check(words(label) <= 6, `${pair.name} label over 6 words: ${label}`);
  check(label.startsWith("both "), `${pair.name} label should start with both: ${label}`);
  check(label !== "closest unfinished side project", `${pair.name} used the generic fallback`);
  check(JSON.stringify(picks) === JSON.stringify(again), `${pair.name} label not deterministic`);
  return { pair: pair.name, label, score: picks[0]?.score ?? null, whyTalk: picks[0]?.whyTalk ?? "" };
});
console.log(JSON.stringify({ pairLabels }, null, 2));

const stubMeetup = await meetupPrompt(mayaSide, denizSide);
const mayaProject: TwinCandidate = {
  projectId: "00000000-0000-4000-8000-000000000021",
  ownerLogin: "maya",
  title: "receipt-scan",
  purpose: "Turns receipt photos into structured expenses.",
  tags: ["receipts", "expenses"],
  stack: ["TypeScript"],
  whatWorks: "turn a receipt photo into structured expenses",
  stoppedAt: "no dashboard yet",
};
const denizProject: TwinCandidate = {
  projectId: "00000000-0000-4000-8000-000000000022",
  ownerLogin: "deniz",
  title: "freelancer-board",
  purpose: "A freelancer dashboard for invoices.",
  tags: ["dashboard", "invoices"],
  stack: ["TypeScript"],
  whatWorks: "a freelancer dashboard",
  stoppedAt: "still types in every receipt",
};
const otherParser: TwinCandidate = {
  projectId: "00000000-0000-4000-8000-000000000023",
  ownerLogin: "leo",
  title: "receipt-bot",
  purpose: "Another receipt parser with no dashboard gap.",
  tags: ["receipts"],
  stack: ["Python"],
  whatWorks: "parse a folder of receipt images",
  stoppedAt: "export to csv",
};
const complement = await pickTwins(mayaProject, [otherParser, denizProject]);
console.log(
  JSON.stringify(
    {
      meetup: { source: stubMeetup.source, prompt: stubMeetup.prompt },
      complement: complement.picks.map((pick) => ({
        projectId: pick.projectId,
        label: pick.label,
        score: pick.score,
        whyTalk: pick.whyTalk,
      })),
    },
    null,
    2,
  ),
);
check(stubMeetup.source === "stub", "stub meetup should not call openai");
check(words(stubMeetup.prompt) <= 40, `stub meetup over 40 words: ${stubMeetup.prompt}`);
check(stubMeetup.prompt.toLowerCase().includes("@maya") && stubMeetup.prompt.toLowerCase().includes("@deniz"), "stub meetup missed a login");
check(stubMeetup.prompt.toLowerCase().includes("receipt"), "stub meetup should mention the receipt");
check(/try /i.test(stubMeetup.prompt), "stub meetup should name something to try");
check(complement.picks[0]?.projectId === denizProject.projectId, "complement should outrank the other receipt parser");
check(words(complement.picks[0]?.label ?? "") <= 6, "complement label over 6 words");
check(/try /i.test(complement.picks[0]?.whyTalk ?? ""), "complement whyTalk should say what to try");
check(/has /i.test(complement.picks[0]?.whyTalk ?? "") && /needs /i.test(complement.picks[0]?.whyTalk ?? ""), "complement whyTalk should say who has and who needs");

console.log(`selftest ok in ${totalMs}ms`);
}
