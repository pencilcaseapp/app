ALTER TABLE "folders" RENAME COLUMN "user_id" TO "created_by";--> statement-breakpoint
ALTER TABLE "folders" ALTER COLUMN "created_by" DROP NOT NULL;--> statement-breakpoint
ALTER INDEX "folders_user_id_idx" RENAME TO "folders_created_by_idx";--> statement-breakpoint
ALTER TABLE "folders" DROP CONSTRAINT "folders_user_id_users_id_fkey";--> statement-breakpoint
ALTER TABLE "folders" ADD CONSTRAINT "folders_created_by_users_id_fkey" FOREIGN KEY ("created_by") REFERENCES "users"("id") ON DELETE SET NULL;