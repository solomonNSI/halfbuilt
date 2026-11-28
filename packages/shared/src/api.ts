import { z } from "zod";
import { MEETUP_MESSAGE_MAX_CHARS } from "./constants";
import {
  GraphLink,
  GraphNode,
  Meetup,
  Plan,
  Venue,
  VenuePresence,
  ProjectReport,
  ProjectSummary,
  ScanStatus,
  SpotlightItem,
  StakeSummary,
  Twin,
  UserPublic,
  WallStats,
} from "./domain";

/**
 * THE contract. Every route's request/response schema lives here.
 * Changing it is a contract change: update api and web together.
 */

export const ErrorCode = z.enum([
  "BAD_REQUEST",
  "UNAUTHENTICATED", // no session cookie
  "VERIFY_REQUIRED", // GitHub OAuth needed (staking)
  "FORBIDDEN",
  "NOT_FOUND",
  "CONFLICT",
  "GITHUB_USER_NOT_FOUND",
  "PAYMENT_PROVIDER_ERROR",
  "SHIP_CHECK_FAILED",
  "INTERNAL",
]);
export type ErrorCode = z.infer<typeof ErrorCode>;

export const ApiError = z.object({
  error: z.object({
    code: ErrorCode,
    message: z.string(),
    /** VERIFY_REQUIRED: where to send the browser (GET /auth/github?returnTo=...). */
    verifyUrl: z.string().optional(),
  }),
});
export type ApiError = z.infer<typeof ApiError>;

// ── POST /api/join ── (no auth; sets signed `hb_session` cookie)
export const JoinRequest = z.object({
  githubUsername: z
    .string()
    .trim()
    .min(1)
    .max(39)
    .regex(/^[A-Za-z0-9](?:[A-Za-z0-9-]*[A-Za-z0-9])?$/, "Not a valid GitHub username"),
});
export type JoinRequest = z.infer<typeof JoinRequest>;
export const JoinResponse = z.object({
  user: UserPublic,
  scan: ScanStatus,
});
export type JoinResponse = z.infer<typeof JoinResponse>;

// ── GET /api/scan/status ── (session) latest scan job of the current user
export const ScanStatusResponse = ScanStatus;
export type ScanStatusResponse = z.infer<typeof ScanStatusResponse>;

// ── POST /api/scan ── (session) rescan; returns the new job
export const RescanResponse = ScanStatus;
export type RescanResponse = z.infer<typeof RescanResponse>;

// ── GET /api/me ── (session)
export const MeResponse = z.object({
  user: UserPublic,
  scan: ScanStatus.nullable(),
  /** All the user's reviewed/skipped projects, selected ones first. */
  projects: z.array(ProjectSummary),
  /** Ranked "Your twins" list (the product). */
  twins: z.array(Twin),
  stakes: z.array(StakeSummary),
  /** Where they are, and where they have been. */
  venues: z.array(Venue),
  /** Elite: a connected ChatGPT share link. */
  chatgptUrl: z.string().nullable(),
});
export type MeResponse = z.infer<typeof MeResponse>;

// ── GET /api/graph?focus=<userId> ── (public)
export const GraphQuery = z.object({
  focus: z.string().uuid().optional(),
});
export type GraphQuery = z.infer<typeof GraphQuery>;
export const GraphResponse = z.object({
  nodes: z.array(GraphNode),
  links: z.array(GraphLink),
  stats: WallStats,
});
export type GraphResponse = z.infer<typeof GraphResponse>;

// ── GET /api/wall?since=<iso> ── (public) spotlight feed for /wall
export const WallQuery = z.object({
  since: z.string().datetime({ offset: true }).optional(),
});
export type WallQuery = z.infer<typeof WallQuery>;
export const WallResponse = z.object({
  stats: WallStats,
  /** Newest first. */
  spotlight: z.array(SpotlightItem),
  /** Currently active stakes, soonest deadline first. */
  reviving: z.array(
    z.object({
      stake: StakeSummary,
      project: ProjectSummary,
      user: UserPublic,
    }),
  ),
});
export type WallResponse = z.infer<typeof WallResponse>;

// ── GET /api/projects/:id ── (public; report only for a viewer with a paid stake on it)
export const ProjectDetailResponse = z.object({
  project: ProjectSummary,
  owner: UserPublic,
  twins: z.array(Twin),
  report: ProjectReport.nullable(),
});
export type ProjectDetailResponse = z.infer<typeof ProjectDetailResponse>;

// ── PATCH /api/projects/:id ── (session, owner only) pick 3 + confession
export const PatchProjectRequest = z
  .object({
    selected: z.boolean().optional(),
    /** "Where did you stop?" */
    confession: z.string().trim().max(280).nullable().optional(),
    /** "What already works?" */
    whatWorks: z.string().trim().max(280).nullable().optional(),
  })
  .refine(
    (v) => v.selected !== undefined || v.confession !== undefined || v.whatWorks !== undefined,
    "Nothing to update",
  );
export type PatchProjectRequest = z.infer<typeof PatchProjectRequest>;
/** 409 CONFLICT when selecting a 4th project. */
export const PatchProjectResponse = ProjectSummary;
export type PatchProjectResponse = z.infer<typeof PatchProjectResponse>;

// ── POST /api/projects ── (session) add an unpushed project (no repo)
export const CreateUnpushedProjectRequest = z.object({
  title: z.string().trim().min(1).max(80),
  description: z.string().trim().min(1).max(280),
});
export type CreateUnpushedProjectRequest = z.infer<typeof CreateUnpushedProjectRequest>;
export const CreateUnpushedProjectResponse = ProjectSummary;
export type CreateUnpushedProjectResponse = z.infer<typeof CreateUnpushedProjectResponse>;

// ── GET /auth/github?returnTo=/path ── redirect to GitHub (identity only, no scopes)
export const AuthGithubQuery = z.object({
  returnTo: z.string().startsWith("/").optional(),
});
export type AuthGithubQuery = z.infer<typeof AuthGithubQuery>;
// ── GET /auth/github/callback?code&state ── verifies login === session user (or creates session), redirects to returnTo
// ── POST /auth/logout ── 204, clears cookie

// ── POST /api/stakes ── (session + verified; 403 VERIFY_REQUIRED otherwise)
export const CreateStakeRequest = z.object({
  projectId: z.string().uuid(),
  deadlineDays: z.union([z.literal(7), z.literal(14)]),
});
export type CreateStakeRequest = z.infer<typeof CreateStakeRequest>;
export const CreateStakeResponse = z.object({
  stake: StakeSummary,
  /** Mollie hosted checkout (test mode). */
  checkoutUrl: z.string().url(),
});
export type CreateStakeResponse = z.infer<typeof CreateStakeResponse>;

// ── GET /api/stakes/:id ── (session, staker only) polled by /stake/[id] until status != pending
export const TwinAtStake = z.object({
  user: UserPublic,
  project: ProjectSummary,
  label: z.string(),
  /** That twin already shipped (refunded/shipped stake on their project). */
  shipped: z.boolean(),
});
export type TwinAtStake = z.infer<typeof TwinAtStake>;

export const StakeDetailResponse = z.object({
  stake: StakeSummary,
  project: ProjectSummary,
  /** Present once the stake is paid (active/shipped/refunded/missed). */
  report: ProjectReport.nullable(),
  /** Twins who take this €5 if the staker misses and they ship. */
  twinsAtStake: z.array(TwinAtStake).optional(),
  /** Missed stakes: who took the €5 (null = room pot). */
  forfeitTo: UserPublic.nullable().optional(),
  /** Active stakes: GitHub shows a push after payment (null = unpushed project / unknown). */
  pushDetected: z.boolean().nullable().optional(),
  pushedAt: z.string().datetime({ offset: true }).nullable().optional(),
});
export type StakeDetailResponse = z.infer<typeof StakeDetailResponse>;

// ── POST /api/stakes/:id/simulate-miss ── (session, staker only, stake active; test-mode demo tool)
// Moves the deadline into the past and runs the miss/forfeit logic immediately. Returns StakeDetailResponse.
export const SimulateMissResponse = StakeDetailResponse;
export type SimulateMissResponse = z.infer<typeof SimulateMissResponse>;

// ── POST /api/stakes/:id/ship ── (session, staker only; stake must be active)
export const ShipStakeRequest = z.object({
  demoUrl: z.string().url(),
});
export type ShipStakeRequest = z.infer<typeof ShipStakeRequest>;
export const ShipChecks = z.object({
  /** Repo has a push after the stake was paid (unpushed projects: skipped = true). */
  newPush: z.boolean(),
  /** demoUrl responded 2xx/3xx. */
  demoUrlOk: z.boolean(),
});
export type ShipChecks = z.infer<typeof ShipChecks>;
/** 422 SHIP_CHECK_FAILED (with checks in the message) when a check fails. */
export const ShipStakeResponse = z.object({
  stake: StakeSummary,
  checks: ShipChecks,
  refundId: z.string().nullable(),
});
export type ShipStakeResponse = z.infer<typeof ShipStakeResponse>;

// ── POST /api/meetups ── (session) Open a short chat with a twin. Returns the existing open meetup for the pair if any.
// 409 CONFLICT when the other builder hasn't joined Halfbuilt themselves (theirOwner.inRoom === false).
export const CreateMeetupRequest = z.object({
  myProjectId: z.string().uuid(),
  theirProjectId: z.string().uuid(),
});
export type CreateMeetupRequest = z.infer<typeof CreateMeetupRequest>;
export const MeetupResponse = z.object({ meetup: Meetup });
export type MeetupResponse = z.infer<typeof MeetupResponse>;

// ── GET /api/meetups ── (session) every meetup the viewer is part of, newest first (polled every few seconds)
export const MeetupsResponse = z.object({ meetups: z.array(Meetup) });
export type MeetupsResponse = z.infer<typeof MeetupsResponse>;

// ── POST /api/meetups/:id/respond ── (session, recipient only, status must be requested)
export const RespondMeetupRequest = z.object({ action: z.enum(["accept", "decline"]) });
export type RespondMeetupRequest = z.infer<typeof RespondMeetupRequest>;

// ── POST /api/meetups/:id/progress ── (session, either side; accepted → met → building)
export const ProgressMeetupRequest = z.object({ status: z.enum(["met", "building"]) });
export type ProgressMeetupRequest = z.infer<typeof ProgressMeetupRequest>;

// ── POST /api/plans/checkout ── (session) Mollie test checkout for Pro
export const CreatePlanCheckoutRequest = z.object({ plan: z.enum(["pro", "elite"]) });
export type CreatePlanCheckoutRequest = z.infer<typeof CreatePlanCheckoutRequest>;
export const CreatePlanCheckoutResponse = z.object({
  checkoutId: z.string().uuid(),
  checkoutUrl: z.string().url(),
});
export type CreatePlanCheckoutResponse = z.infer<typeof CreatePlanCheckoutResponse>;

// ── GET /api/plans/checkout/:id ── (session) sync Mollie, then the user's plan
export const PlanCheckoutResponse = z.object({
  id: z.string().uuid(),
  status: z.enum(["pending", "paid", "failed"]),
  plan: Plan,
});
export type PlanCheckoutResponse = z.infer<typeof PlanCheckoutResponse>;

export const CreateVenueRequest = z.object({
  name: z.string().trim().min(1).max(80),
  presence: VenuePresence,
});
export type CreateVenueRequest = z.infer<typeof CreateVenueRequest>;
export const VenuesResponse = z.object({ venues: z.array(Venue) });
export type VenuesResponse = z.infer<typeof VenuesResponse>;

export const ConnectChatgptRequest = z.object({
  url: z.string().url().max(500).nullable(),
});
export type ConnectChatgptRequest = z.infer<typeof ConnectChatgptRequest>;
export const ConnectChatgptResponse = z.object({ chatgptUrl: z.string().nullable() });
export type ConnectChatgptResponse = z.infer<typeof ConnectChatgptResponse>;

// ── POST /api/meetups/:id/messages ── (session, either builder, meetup still open)
export const SendMeetupMessageRequest = z.object({
  body: z.string().max(MEETUP_MESSAGE_MAX_CHARS),
});
export type SendMeetupMessageRequest = z.infer<typeof SendMeetupMessageRequest>;

// ── POST /webhooks/mollie ── (API host, form-encoded `id=tr_...`) → 200 always after idempotent update

// ── GET /api/room ── public headcount
export const RoomCountResponse = z.object({
  users: z.number().int().nonnegative(),
});
export type RoomCountResponse = z.infer<typeof RoomCountResponse>;

// ── GET /health ── { ok: true }
export const HealthResponse = z.object({ ok: z.literal(true) });
export type HealthResponse = z.infer<typeof HealthResponse>;
