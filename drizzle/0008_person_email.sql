ALTER TABLE "person" ADD COLUMN "email" text;--> statement-breakpoint
CREATE UNIQUE INDEX "person_email" ON "person" USING btree ("workspace_id","email");