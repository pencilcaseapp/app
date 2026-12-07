ALTER TABLE "folder_members" ALTER COLUMN "user_id" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "folder_members" ADD COLUMN "email" text;--> statement-breakpoint
ALTER TABLE "folder_members" ADD COLUMN "accepted_at" timestamp;--> statement-breakpoint
CREATE UNIQUE INDEX "folder_members_folder_id_email_idx" ON "folder_members" ("folder_id","email");--> statement-breakpoint
ALTER TABLE "folder_members" ADD CONSTRAINT "folder_members_member_or_invite_check" CHECK ("user_id" IS NOT NULL OR "email" IS NOT NULL);
