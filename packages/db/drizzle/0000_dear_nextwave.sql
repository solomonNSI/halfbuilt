CREATE TYPE "public"."ai_source" AS ENUM('openai', 'stub');--> statement-breakpoint
CREATE TYPE "public"."edge_kind" AS ENUM('twin', 'complements');--> statement-breakpoint
CREATE TYPE "public"."event_kind" AS ENUM('join', 'scan_done', 'stake_active', 'shipped', 'refunded', 'missed');--> statement-breakpoint
CREATE TYPE "public"."project_scan_status" AS ENUM('pending', 'reviewed', 'skipped', 'failed');--> statement-breakpoint
CREATE TYPE "public"."project_source" AS ENUM('github', 'unpushed');--> statement-breakpoint
CREATE TYPE "public"."scan_job_status" AS ENUM('queued', 'running', 'done', 'failed');--> statement-breakpoint
CREATE TYPE "public"."stage" AS ENUM('idea', 'mvp', 'stalled', 'shipped');--> statement-breakpoint
CREATE TYPE "public"."stake_status" AS ENUM('pending', 'active', 'shipped', 'refunded', 'missed', 'failed');--> statement-breakpoint
CREATE TYPE "public"."verdict" AS ENUM('real', 'boilerplate', 'empty');--> statement-breakpoint
CREATE TABLE "edges" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"a_project_id" uuid NOT NULL,
	"b_project_id" uuid NOT NULL,
	"kind" "edge_kind" DEFAULT 'twin' NOT NULL,
	"score" real DEFAULT 0 NOT NULL,
	"label" text NOT NULL,
	"why_talk" text,
	"source" "ai_source" NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "events" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"kind" "event_kind" NOT NULL,
	"user_id" uuid NOT NULL,
	"project_id" uuid,
	"stake_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "payments" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"mollie_payment_id" text NOT NULL,
	"stake_id" uuid,
	"user_id" uuid NOT NULL,
	"amount_cents" integer NOT NULL,
	"status" text NOT NULL,
	"raw" jsonb,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "payments_mollie_payment_id_unique" UNIQUE("mollie_payment_id")
);
--> statement-breakpoint
CREATE TABLE "projects" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"source" "project_source" DEFAULT 'github' NOT NULL,
	"repo_full_name" text,
	"repo_id" bigint,
	"title" text NOT NULL,
	"description" text,
	"url" text,
	"homepage_url" text,
	"is_private" boolean DEFAULT false NOT NULL,
	"language" text,
	"topics" text[] DEFAULT '{}'::text[] NOT NULL,
	"stars" integer DEFAULT 0 NOT NULL,
	"open_issues" integer DEFAULT 0 NOT NULL,
	"commits_90d" integer DEFAULT 0 NOT NULL,
	"gh_pushed_at" timestamp with time zone,
	"gh_created_at" timestamp with time zone,
	"readme_sha" text,
	"readme_text" text,
	"review" jsonb,
	"review_source" "ai_source",
	"verdict" "verdict",
	"purpose" text,
	"one_liner" text,
	"stage" "stage",
	"percent_built" integer,
	"halfbuilt_score" integer,
	"tags" text[] DEFAULT '{}'::text[] NOT NULL,
	"stack" text[] DEFAULT '{}'::text[] NOT NULL,
	"embedding" vector(1536),
	"selected" boolean DEFAULT false NOT NULL,
	"confession" text,
	"scan_status" "project_scan_status" DEFAULT 'pending' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "scan_jobs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"status" "scan_job_status" DEFAULT 'queued' NOT NULL,
	"progress" integer DEFAULT 0 NOT NULL,
	"total" integer DEFAULT 0 NOT NULL,
	"processed" integer DEFAULT 0 NOT NULL,
	"message" text,
	"error" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"started_at" timestamp with time zone,
	"finished_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "sessions" (
	"id" text PRIMARY KEY NOT NULL,
	"user_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"expires_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
CREATE TABLE "stakes" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"project_id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	"amount_cents" integer DEFAULT 500 NOT NULL,
	"deadline_days" integer NOT NULL,
	"deadline_at" timestamp with time zone NOT NULL,
	"status" "stake_status" DEFAULT 'pending' NOT NULL,
	"mollie_payment_id" text,
	"mollie_refund_id" text,
	"demo_url" text,
	"ship_check" jsonb,
	"paid_at" timestamp with time zone,
	"shipped_at" timestamp with time zone,
	"refunded_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "stakes_mollie_payment_id_unique" UNIQUE("mollie_payment_id")
);
--> statement-breakpoint
CREATE TABLE "users" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"github_login" text NOT NULL,
	"github_id" bigint,
	"name" text,
	"avatar_url" text,
	"bio" text,
	"is_seed" boolean DEFAULT false NOT NULL,
	"verified_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"last_seen_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "edges" ADD CONSTRAINT "edges_a_project_id_projects_id_fk" FOREIGN KEY ("a_project_id") REFERENCES "public"."projects"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "edges" ADD CONSTRAINT "edges_b_project_id_projects_id_fk" FOREIGN KEY ("b_project_id") REFERENCES "public"."projects"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "events" ADD CONSTRAINT "events_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "events" ADD CONSTRAINT "events_project_id_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."projects"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "events" ADD CONSTRAINT "events_stake_id_stakes_id_fk" FOREIGN KEY ("stake_id") REFERENCES "public"."stakes"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payments" ADD CONSTRAINT "payments_stake_id_stakes_id_fk" FOREIGN KEY ("stake_id") REFERENCES "public"."stakes"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payments" ADD CONSTRAINT "payments_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "projects" ADD CONSTRAINT "projects_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "scan_jobs" ADD CONSTRAINT "scan_jobs_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sessions" ADD CONSTRAINT "sessions_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "stakes" ADD CONSTRAINT "stakes_project_id_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."projects"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "stakes" ADD CONSTRAINT "stakes_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "edges_pair_kind_idx" ON "edges" USING btree ("a_project_id","b_project_id","kind");--> statement-breakpoint
CREATE INDEX "edges_b_idx" ON "edges" USING btree ("b_project_id");--> statement-breakpoint
CREATE INDEX "events_created_idx" ON "events" USING btree ("created_at");--> statement-breakpoint
CREATE INDEX "payments_stake_idx" ON "payments" USING btree ("stake_id");--> statement-breakpoint
CREATE INDEX "projects_user_idx" ON "projects" USING btree ("user_id");--> statement-breakpoint
CREATE UNIQUE INDEX "projects_user_repo_idx" ON "projects" USING btree ("user_id","repo_full_name");--> statement-breakpoint
CREATE INDEX "projects_embedding_idx" ON "projects" USING hnsw ("embedding" vector_cosine_ops);--> statement-breakpoint
CREATE INDEX "scan_jobs_user_idx" ON "scan_jobs" USING btree ("user_id","created_at");--> statement-breakpoint
CREATE INDEX "sessions_user_idx" ON "sessions" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "stakes_project_idx" ON "stakes" USING btree ("project_id");--> statement-breakpoint
CREATE INDEX "stakes_user_idx" ON "stakes" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "stakes_status_idx" ON "stakes" USING btree ("status");--> statement-breakpoint
CREATE UNIQUE INDEX "users_github_login_lower_idx" ON "users" USING btree (lower("github_login"));--> statement-breakpoint
CREATE UNIQUE INDEX "users_github_id_idx" ON "users" USING btree ("github_id");