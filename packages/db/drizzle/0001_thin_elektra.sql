CREATE TYPE "public"."meetup_status" AS ENUM('requested', 'accepted', 'declined', 'met', 'building');--> statement-breakpoint
ALTER TYPE "public"."event_kind" ADD VALUE 'meetup_accepted';--> statement-breakpoint
ALTER TYPE "public"."event_kind" ADD VALUE 'building_together';--> statement-breakpoint
CREATE TABLE "meetups" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"from_user_id" uuid NOT NULL,
	"to_user_id" uuid NOT NULL,
	"from_project_id" uuid NOT NULL,
	"to_project_id" uuid NOT NULL,
	"status" "meetup_status" DEFAULT 'requested' NOT NULL,
	"prompt" text NOT NULL,
	"prompt_source" "ai_source" NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"accepted_at" timestamp with time zone,
	"met_at" timestamp with time zone,
	"building_at" timestamp with time zone,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "events" ADD COLUMN "meetup_id" uuid;--> statement-breakpoint
ALTER TABLE "projects" ADD COLUMN "what_works" text;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "joined_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "meetups" ADD CONSTRAINT "meetups_from_user_id_users_id_fk" FOREIGN KEY ("from_user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "meetups" ADD CONSTRAINT "meetups_to_user_id_users_id_fk" FOREIGN KEY ("to_user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "meetups" ADD CONSTRAINT "meetups_from_project_id_projects_id_fk" FOREIGN KEY ("from_project_id") REFERENCES "public"."projects"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "meetups" ADD CONSTRAINT "meetups_to_project_id_projects_id_fk" FOREIGN KEY ("to_project_id") REFERENCES "public"."projects"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "meetups_to_idx" ON "meetups" USING btree ("to_user_id","status");--> statement-breakpoint
CREATE INDEX "meetups_from_idx" ON "meetups" USING btree ("from_user_id","status");--> statement-breakpoint
ALTER TABLE "events" ADD CONSTRAINT "events_meetup_id_meetups_id_fk" FOREIGN KEY ("meetup_id") REFERENCES "public"."meetups"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
UPDATE "users" SET "joined_at" = "created_at" WHERE "joined_at" IS NULL AND "id" IN (SELECT DISTINCT "user_id" FROM "sessions");
