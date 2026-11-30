ALTER TABLE "daily_stats" ADD COLUMN "folders_created" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "daily_stats" ADD COLUMN "folders_deleted" integer DEFAULT 0 NOT NULL;
