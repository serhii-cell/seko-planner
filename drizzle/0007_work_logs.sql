ALTER TABLE "task" ADD COLUMN "effort" integer;--> statement-breakpoint
ALTER TABLE "time_entry" ADD COLUMN "note" text DEFAULT '' NOT NULL;