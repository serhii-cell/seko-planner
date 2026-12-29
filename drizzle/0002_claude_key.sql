CREATE TABLE "claude_key" (
	"workspace_id" text NOT NULL,
	"email" text NOT NULL,
	"hash" text NOT NULL,
	"time_zone" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"last_used_at" timestamp with time zone,
	CONSTRAINT "claude_key_workspace_id_email_pk" PRIMARY KEY("workspace_id","email"),
	CONSTRAINT "claude_key_hash_unique" UNIQUE("hash")
);
--> statement-breakpoint
ALTER TABLE "claude_key" ADD CONSTRAINT "claude_key_workspace_id_email_member_workspace_id_email_fk" FOREIGN KEY ("workspace_id","email") REFERENCES "public"."member"("workspace_id","email") ON DELETE cascade ON UPDATE no action;