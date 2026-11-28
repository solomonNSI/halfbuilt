import { z } from "zod";
import { PLANS } from "./constants";

export const Stage = z.enum(["idea", "mvp", "stalled", "shipped"]);
export type Stage = z.infer<typeof Stage>;

export const Verdict = z.enum(["real", "boilerplate", "empty"]);
export type Verdict = z.infer<typeof Verdict>;

export const LookingFor = z.enum(["collab", "finisher", "none"]);
export type LookingFor = z.infer<typeof LookingFor>;

export const ProjectSource = z.enum(["github", "unpushed"]);
export type ProjectSource = z.infer<typeof ProjectSource>;

export const ProjectScanStatus = z.enum(["pending", "reviewed", "skipped", "failed"]);
export type ProjectScanStatus = z.infer<typeof ProjectScanStatus>;

export const ScanJobStatus = z.enum(["queued", "running", "done", "failed"]);
export type ScanJobStatus = z.infer<typeof ScanJobStatus>;

export const StakeStatus = z.enum([
  "pending", // payment created, waiting for Mollie webhook
  "active", // paid, deadline running, report unlocked, node "reviving"
  "shipped", // ship checks passed, refund requested
  "refunded", // Mollie refund confirmed/created
  "missed", // deadline passed without shipping, stake goes to the pot
  "failed", // payment failed / canceled / expired
]);
export type StakeStatus = z.infer<typeof StakeStatus>;

export const AiSource = z.enum(["openai", "stub"]);
export type AiSource = z.infer<typeof AiSource>;

export const EdgeKind = z.enum(["twin", "complements"]);
export type EdgeKind = z.infer<typeof EdgeKind>;

export const EventKind = z.enum([
  "join",
  "scan_done",
  "stake_active",
  "shipped",
  "refunded",
  "missed",
  "meetup_requested",
  "meetup_accepted",
  "building_together",
]);
export type EventKind = z.infer<typeof EventKind>;

export const Plan = z.enum(PLANS);
export type Plan = z.infer<typeof Plan>;

export const VenuePresence = z.enum(["here", "been"]);
export type VenuePresence = z.infer<typeof VenuePresence>;

export const MeetupStatus = z.enum([
  "requested", // waiting for the other builder
  "accepted",
  "declined",
  "met", // either side confirmed they talked
  "building", // they agreed to do something together
]);
export type MeetupStatus = z.infer<typeof MeetupStatus>;

export const Uuid = z.string().uuid();

export const Venue = z.object({
  id: Uuid,
  name: z.string(),
  presence: VenuePresence,
  createdAt: z.string().datetime({ offset: true }),
});
export type Venue = z.infer<typeof Venue>;

export const UserPublic = z.object({
  id: Uuid,
  login: z.string(),
  name: z.string().nullable(),
  avatarUrl: z.string().nullable(),
  isSeed: z.boolean(),
  /** GitHub OAuth done: proven to own this login. Required before staking. */
  verified: z.boolean(),
  /** Joined Halfbuilt themselves (not seeded/imported), so they can accept a meetup. */
  inRoom: z.boolean(),
  plan: Plan,
});
export type UserPublic = z.infer<typeof UserPublic>;

export const StakeSummary = z.object({
  id: Uuid,
  projectId: Uuid,
  userId: Uuid,
  amountCents: z.number().int(),
  deadlineDays: z.number().int(),
  deadlineAt: z.string().datetime({ offset: true }),
  status: StakeStatus,
  demoUrl: z.string().nullable(),
  paidAt: z.string().datetime({ offset: true }).nullable(),
  shippedAt: z.string().datetime({ offset: true }).nullable(),
  refundedAt: z.string().datetime({ offset: true }).nullable(),
  createdAt: z.string().datetime({ offset: true }),
  /** Missed stakes only: the twin who shipped first and takes this €5 (null = room pot). */
  forfeitToUserId: Uuid.nullable().optional(),
});
export type StakeSummary = z.infer<typeof StakeSummary>;

/** Free view of a project: what everyone sees on the graph and the twins list. */
export const ProjectSummary = z.object({
  id: Uuid,
  userId: Uuid,
  ownerLogin: z.string(),
  source: ProjectSource,
  repoFullName: z.string().nullable(),
  title: z.string(),
  url: z.string().nullable(),
  purpose: z.string().nullable(),
  /** Reviewer's one-line take (free). */
  oneLiner: z.string().nullable(),
  stage: Stage.nullable(),
  percentBuilt: z.number().int().min(0).max(100).nullable(),
  tags: z.array(z.string()),
  stack: z.array(z.string()),
  pushedAt: z.string().datetime({ offset: true }).nullable(),
  stars: z.number().int(),
  /** On the graph (max 3 per user). */
  selected: z.boolean(),
  /** "Where did you stop?" / why it died (optional, user-written). */
  confession: z.string().nullable(),
  /** "What already works?" (optional, user-written). */
  whatWorks: z.string().nullable(),
  scanStatus: ProjectScanStatus,
  isSeed: z.boolean(),
  /** Latest active/shipped stake on this project, drives "reviving" + countdown. */
  activeStake: StakeSummary.nullable(),
});
export type ProjectSummary = z.infer<typeof ProjectSummary>;

/** Full Reviewer report: unlocked by a paid stake on the project. */
export const ProjectReport = z.object({
  projectId: Uuid,
  verdict: Verdict,
  purpose: z.string(),
  stage: Stage,
  percentBuilt: z.number().int().min(0).max(100),
  missingToFinish: z.array(z.string()),
  whyItDied: z.string(),
  finishingPlan: z.array(z.string()),
  otherHalf: z.string(),
  lookingFor: LookingFor,
  source: AiSource,
  /** True once the stake-time deep review (OPENAI_REPORT_MODEL) has replaced the scan-time review. */
  deep: z.boolean(),
});
export type ProjectReport = z.infer<typeof ProjectReport>;

export const Twin = z.object({
  edgeId: Uuid,
  /** ≤6 words, e.g. "both abandoned WhatsApp voice bots". */
  label: z.string(),
  /** One sentence: why you two should talk. */
  whyTalk: z.string().nullable(),
  score: z.number(),
  kind: EdgeKind,
  mine: ProjectSummary,
  theirs: ProjectSummary,
  theirOwner: UserPublic,
});
export type Twin = z.infer<typeof Twin>;

export const ScanStatus = z.object({
  jobId: Uuid,
  status: ScanJobStatus,
  progress: z.number().int().min(0).max(100),
  total: z.number().int(),
  processed: z.number().int(),
  message: z.string().nullable(),
  error: z.string().nullable(),
});
export type ScanStatus = z.infer<typeof ScanStatus>;

export const GraphNode = z.object({
  /** "u:<userId>" or "p:<projectId>" */
  id: z.string(),
  kind: z.enum(["user", "project"]),
  label: z.string(),
  userId: Uuid,
  projectId: Uuid.nullable(),
  avatarUrl: z.string().nullable(),
  stage: Stage.nullable(),
  oneLiner: z.string().nullable(),
  isSeed: z.boolean(),
  reviving: z.boolean(),
  deadlineAt: z.string().datetime({ offset: true }).nullable(),
  /** Relative node size. */
  val: z.number(),
});
export type GraphNode = z.infer<typeof GraphNode>;

export const GraphLink = z.object({
  id: z.string(),
  source: z.string(),
  target: z.string(),
  kind: z.enum(["owns", "twin", "complements"]),
  label: z.string().nullable(),
});
export type GraphLink = z.infer<typeof GraphLink>;

export const WallStats = z.object({
  /** Non-seed users with at least one reviewed project. */
  realBuilders: z.number().int(),
  seedBuilders: z.number().int(),
  projects: z.number().int(),
  reviving: z.number().int(),
  shipped: z.number().int(),
  /** Sum of missed stakes nobody's twin claimed, in cents. */
  potCents: z.number().int(),
  /** Sum of missed stakes claimed by a twin who shipped, in cents. */
  toTwinsCents: z.number().int().optional(),
  /** Meetups accepted, met or building. */
  meetups: z.number().int(),
  /** Pairs who said they're building something together. */
  buildingTogether: z.number().int(),
});
export type WallStats = z.infer<typeof WallStats>;

export const MeetupMessage = z.object({
  id: Uuid,
  userId: Uuid,
  login: z.string(),
  body: z.string(),
  createdAt: z.string().datetime({ offset: true }),
});
export type MeetupMessage = z.infer<typeof MeetupMessage>;

export const Meetup = z.object({
  id: Uuid,
  status: MeetupStatus,
  /** Relative to the viewer: they sent it, or it's waiting for their answer. */
  direction: z.enum(["outgoing", "incoming"]),
  fromUser: UserPublic,
  toUser: UserPublic,
  fromProject: ProjectSummary,
  toProject: ProjectSummary,
  /** One sentence on both screens: what to talk about / try together right now. */
  prompt: z.string(),
  /** Short thread between the two builders. Capped. */
  messages: z.array(MeetupMessage),
  createdAt: z.string().datetime({ offset: true }),
  acceptedAt: z.string().datetime({ offset: true }).nullable(),
  metAt: z.string().datetime({ offset: true }).nullable(),
});
export type Meetup = z.infer<typeof Meetup>;

export const SpotlightItem = z.object({
  eventId: Uuid,
  kind: EventKind,
  at: z.string().datetime({ offset: true }),
  user: UserPublic,
  project: ProjectSummary.nullable(),
  /** Twin labels for the project (or the user's top projects). */
  twinLabels: z.array(z.string()),
  stake: StakeSummary.nullable(),
  /** meetup_accepted / building_together events: the pair and their prompt. */
  meetup: z
    .object({
      partner: UserPublic,
      partnerProject: ProjectSummary,
      prompt: z.string(),
      status: MeetupStatus,
    })
    .nullable(),
  /** "missed" events: the twin who takes the €5 (null = room pot). */
  beneficiary: UserPublic.nullable().optional(),
});
export type SpotlightItem = z.infer<typeof SpotlightItem>;
