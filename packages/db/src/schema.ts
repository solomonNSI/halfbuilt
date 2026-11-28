import { sql } from "drizzle-orm";
import {
  bigint,
  boolean,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  real,
  text,
  timestamp,
  uniqueIndex,
  uuid,
  vector,
} from "drizzle-orm/pg-core";

const createdAt = () => timestamp("created_at", { withTimezone: true }).notNull().defaultNow();
const updatedAt = () =>
  timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow()
    .$onUpdate(() => new Date());

export const stageEnum = pgEnum("stage", ["idea", "mvp", "stalled", "shipped"]);
export const verdictEnum = pgEnum("verdict", ["real", "boilerplate", "empty"]);
export const projectSourceEnum = pgEnum("project_source", ["github", "unpushed"]);
export const projectScanStatusEnum = pgEnum("project_scan_status", ["pending", "reviewed", "skipped", "failed"]);
export const scanJobStatusEnum = pgEnum("scan_job_status", ["queued", "running", "done", "failed"]);
export const stakeStatusEnum = pgEnum("stake_status", ["pending", "active", "shipped", "refunded", "missed", "failed"]);
export const aiSourceEnum = pgEnum("ai_source", ["openai", "stub"]);
export const edgeKindEnum = pgEnum("edge_kind", ["twin", "complements"]);
export const eventKindEnum = pgEnum("event_kind", [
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
export const meetupStatusEnum = pgEnum("meetup_status", ["requested", "accepted", "declined", "met", "building"]);
export const userPlanEnum = pgEnum("user_plan", ["free", "pro", "elite"]);
export const venuePresenceEnum = pgEnum("venue_presence", ["here", "been"]);
export const planCheckoutStatusEnum = pgEnum("plan_checkout_status", ["pending", "paid", "failed"]);

export const users = pgTable(
  "users",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    /** Canonical GitHub login casing as returned by the GitHub API. */
    githubLogin: text("github_login").notNull(),
    githubId: bigint("github_id", { mode: "number" }),
    name: text("name"),
    avatarUrl: text("avatar_url"),
    bio: text("bio"),
    isSeed: boolean("is_seed").notNull().default(false),
    /** Set by GitHub OAuth callback once login matches: required to stake. */
    verifiedAt: timestamp("verified_at", { withTimezone: true }),
    /** Set when the person joins themselves (POST /api/join or OAuth); null for seeded/imported users. */
    joinedAt: timestamp("joined_at", { withTimezone: true }),
    plan: userPlanEnum("plan").notNull().default("free"),
    /** ChatGPT share link. Elite only. Null until they connect one. */
    chatgptUrl: text("chatgpt_url"),
    createdAt: createdAt(),
    lastSeenAt: timestamp("last_seen_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("users_github_login_lower_idx").on(sql`lower(${t.githubLogin})`),
    uniqueIndex("users_github_id_idx").on(t.githubId),
  ],
);

export const sessions = pgTable(
  "sessions",
  {
    /** Random token; the cookie carries it HMAC-signed with SESSION_SECRET. */
    id: text("id").primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    createdAt: createdAt(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  },
  (t) => [index("sessions_user_idx").on(t.userId)],
);

export const projects = pgTable(
  "projects",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    source: projectSourceEnum("source").notNull().default("github"),
    repoFullName: text("repo_full_name"),
    repoId: bigint("repo_id", { mode: "number" }),
    title: text("title").notNull(),
    description: text("description"),
    url: text("url"),
    homepageUrl: text("homepage_url"),
    isPrivate: boolean("is_private").notNull().default(false),
    // GitHub facts
    language: text("language"),
    topics: text("topics").array().notNull().default(sql`'{}'::text[]`),
    stars: integer("stars").notNull().default(0),
    openIssues: integer("open_issues").notNull().default(0),
    commits90d: integer("commits_90d").notNull().default(0),
    ghPushedAt: timestamp("gh_pushed_at", { withTimezone: true }),
    ghCreatedAt: timestamp("gh_created_at", { withTimezone: true }),
    readmeSha: text("readme_sha"),
    /** Truncated README; cleared after review (privacy). */
    readmeText: text("readme_text"),
    // Reviewer output (full JSON in `review`, hot fields denormalised)
    review: jsonb("review"),
    reviewSource: aiSourceEnum("review_source"),
    verdict: verdictEnum("verdict"),
    purpose: text("purpose"),
    oneLiner: text("one_liner"),
    stage: stageEnum("stage"),
    percentBuilt: integer("percent_built"),
    halfbuiltScore: integer("halfbuilt_score"),
    tags: text("tags").array().notNull().default(sql`'{}'::text[]`),
    stack: text("stack").array().notNull().default(sql`'{}'::text[]`),
    embedding: vector("embedding", { dimensions: 1536 }),
    // User choices
    selected: boolean("selected").notNull().default(false),
    /** "Where did you stop?" */
    confession: text("confession"),
    /** "What already works?" */
    whatWorks: text("what_works"),
    scanStatus: projectScanStatusEnum("scan_status").notNull().default("pending"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    index("projects_user_idx").on(t.userId),
    uniqueIndex("projects_user_repo_idx").on(t.userId, t.repoFullName),
    index("projects_embedding_idx").using("hnsw", t.embedding.op("vector_cosine_ops")),
  ],
);

export const edges = pgTable(
  "edges",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    /** The project whose Reviewer pass picked this twin. */
    aProjectId: uuid("a_project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    bProjectId: uuid("b_project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    kind: edgeKindEnum("kind").notNull().default("twin"),
    score: real("score").notNull().default(0),
    /** ≤6 words. */
    label: text("label").notNull(),
    whyTalk: text("why_talk"),
    source: aiSourceEnum("source").notNull(),
    createdAt: createdAt(),
  },
  (t) => [
    uniqueIndex("edges_pair_kind_idx").on(t.aProjectId, t.bProjectId, t.kind),
    index("edges_b_idx").on(t.bProjectId),
  ],
);

export const scanJobs = pgTable(
  "scan_jobs",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    status: scanJobStatusEnum("status").notNull().default("queued"),
    progress: integer("progress").notNull().default(0),
    total: integer("total").notNull().default(0),
    processed: integer("processed").notNull().default(0),
    message: text("message"),
    error: text("error"),
    createdAt: createdAt(),
    startedAt: timestamp("started_at", { withTimezone: true }),
    finishedAt: timestamp("finished_at", { withTimezone: true }),
  },
  (t) => [index("scan_jobs_user_idx").on(t.userId, t.createdAt)],
);

export const stakes = pgTable(
  "stakes",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    projectId: uuid("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    amountCents: integer("amount_cents").notNull().default(500),
    deadlineDays: integer("deadline_days").notNull(),
    deadlineAt: timestamp("deadline_at", { withTimezone: true }).notNull(),
    status: stakeStatusEnum("status").notNull().default("pending"),
    molliePaymentId: text("mollie_payment_id").unique(),
    mollieRefundId: text("mollie_refund_id"),
    demoUrl: text("demo_url"),
    shipCheck: jsonb("ship_check"),
    /** Missed stakes: the twin who shipped first and takes the €5 (null = room pot). */
    forfeitToUserId: uuid("forfeit_to_user_id").references(() => users.id, { onDelete: "set null" }),
    paidAt: timestamp("paid_at", { withTimezone: true }),
    shippedAt: timestamp("shipped_at", { withTimezone: true }),
    refundedAt: timestamp("refunded_at", { withTimezone: true }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index("stakes_project_idx").on(t.projectId), index("stakes_user_idx").on(t.userId), index("stakes_status_idx").on(t.status)],
);

/** Mollie audit log: one row per Mollie payment, updated on every webhook. */
export const payments = pgTable(
  "payments",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    molliePaymentId: text("mollie_payment_id").notNull().unique(),
    stakeId: uuid("stake_id").references(() => stakes.id, { onDelete: "set null" }),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    amountCents: integer("amount_cents").notNull(),
    /** Raw Mollie status: open|pending|authorized|paid|failed|canceled|expired. */
    status: text("status").notNull(),
    raw: jsonb("raw"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index("payments_stake_idx").on(t.stakeId)],
);

/** Where someone is, or where they were. One "here" at a time. */
export const venues = pgTable(
  "venues",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    presence: venuePresenceEnum("presence").notNull(),
    createdAt: createdAt(),
  },
  (t) => [index("venues_user_idx").on(t.userId, t.createdAt)],
);

/** A Mollie checkout that upgrades a user off Free. The stake table stays the €5 bet. */
export const planCheckouts = pgTable(
  "plan_checkouts",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    plan: userPlanEnum("plan").notNull(),
    amountCents: integer("amount_cents").notNull(),
    status: planCheckoutStatusEnum("status").notNull().default("pending"),
    molliePaymentId: text("mollie_payment_id").unique(),
    paidAt: timestamp("paid_at", { withTimezone: true }),
    createdAt: createdAt(),
  },
  (t) => [index("plan_checkouts_user_idx").on(t.userId, t.createdAt)],
);

/** A short chat between two builders about a twin pair of projects. */
export const meetups = pgTable(
  "meetups",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    fromUserId: uuid("from_user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    toUserId: uuid("to_user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    fromProjectId: uuid("from_project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    toProjectId: uuid("to_project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    status: meetupStatusEnum("status").notNull().default("requested"),
    prompt: text("prompt").notNull(),
    promptSource: aiSourceEnum("prompt_source").notNull(),
    createdAt: createdAt(),
    acceptedAt: timestamp("accepted_at", { withTimezone: true }),
    metAt: timestamp("met_at", { withTimezone: true }),
    buildingAt: timestamp("building_at", { withTimezone: true }),
    updatedAt: updatedAt(),
  },
  (t) => [index("meetups_to_idx").on(t.toUserId, t.status), index("meetups_from_idx").on(t.fromUserId, t.status)],
);

/** A few lines between the two people on a meetup. Not an inbox. */
export const meetupMessages = pgTable(
  "meetup_messages",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    meetupId: uuid("meetup_id")
      .notNull()
      .references(() => meetups.id, { onDelete: "cascade" }),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    body: text("body").notNull(),
    createdAt: createdAt(),
  },
  (t) => [index("meetup_messages_meetup_idx").on(t.meetupId, t.createdAt)],
);

/** Feed for the /wall spotlight. */
export const events = pgTable(
  "events",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    kind: eventKindEnum("kind").notNull(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    projectId: uuid("project_id").references(() => projects.id, { onDelete: "cascade" }),
    stakeId: uuid("stake_id").references(() => stakes.id, { onDelete: "cascade" }),
    meetupId: uuid("meetup_id").references(() => meetups.id, { onDelete: "cascade" }),
    createdAt: createdAt(),
  },
  (t) => [index("events_created_idx").on(t.createdAt)],
);

export type User = typeof users.$inferSelect;
export type NewUser = typeof users.$inferInsert;
export type Session = typeof sessions.$inferSelect;
export type Project = typeof projects.$inferSelect;
export type NewProject = typeof projects.$inferInsert;
export type Edge = typeof edges.$inferSelect;
export type NewEdge = typeof edges.$inferInsert;
export type ScanJob = typeof scanJobs.$inferSelect;
export type Stake = typeof stakes.$inferSelect;
export type NewStake = typeof stakes.$inferInsert;
export type Payment = typeof payments.$inferSelect;
export type Event = typeof events.$inferSelect;
export type Meetup = typeof meetups.$inferSelect;
export type NewMeetup = typeof meetups.$inferInsert;
