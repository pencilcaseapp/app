CREATE TABLE "folder_members" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"folder_id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX "folder_members_folder_id_user_id_idx" ON "folder_members" ("folder_id","user_id");--> statement-breakpoint
CREATE INDEX "folder_members_user_id_idx" ON "folder_members" ("user_id");--> statement-breakpoint
ALTER TABLE "folder_members" ADD CONSTRAINT "folder_members_folder_id_folders_id_fkey" FOREIGN KEY ("folder_id") REFERENCES "folders"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "folder_members" ADD CONSTRAINT "folder_members_user_id_users_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id");--> statement-breakpoint
INSERT INTO "folder_members" ("folder_id", "user_id", "created_at")
SELECT "id", "user_id", "created_at" FROM "folders";
