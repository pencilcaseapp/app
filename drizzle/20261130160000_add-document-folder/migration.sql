ALTER TABLE "documents" ADD COLUMN "folder_id" uuid;--> statement-breakpoint
CREATE INDEX "documents_folder_id_idx" ON "documents" ("folder_id");--> statement-breakpoint
ALTER TABLE "documents" ADD CONSTRAINT "documents_folder_id_folders_id_fkey" FOREIGN KEY ("folder_id") REFERENCES "folders"("id") ON DELETE SET NULL;
