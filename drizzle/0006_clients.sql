CREATE TABLE "client" (
	"id" text PRIMARY KEY NOT NULL,
	"workspace_id" text NOT NULL,
	"name" text NOT NULL,
	"domain" text,
	"status" text DEFAULT 'new' NOT NULL,
	"waiting" boolean DEFAULT false NOT NULL,
	"note" text DEFAULT '' NOT NULL,
	"advice" text,
	"service" text DEFAULT '' NOT NULL,
	"help" text DEFAULT '' NOT NULL,
	"country" text DEFAULT '' NOT NULL,
	"signal" text DEFAULT '' NOT NULL,
	"about" text DEFAULT '' NOT NULL,
	"message" text DEFAULT '' NOT NULL,
	"reason" text DEFAULT '' NOT NULL,
	"reasons" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"contacts" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"findings" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"links" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "client_event" (
	"id" text PRIMARY KEY NOT NULL,
	"client_id" text NOT NULL,
	"kind" text NOT NULL,
	"body" text DEFAULT '' NOT NULL,
	"before" text DEFAULT '' NOT NULL,
	"author_email" text NOT NULL,
	"author_name" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "client_run" (
	"id" text PRIMARY KEY NOT NULL,
	"workspace_id" text NOT NULL,
	"checked" integer DEFAULT 0 NOT NULL,
	"added" integer DEFAULT 0 NOT NULL,
	"note" text DEFAULT '' NOT NULL,
	"skipped" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "workspace" ADD COLUMN "client_search" jsonb DEFAULT '{"days":[0,1,2,3,4],"times":["10:00"]}'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "client" ADD CONSTRAINT "client_workspace_id_workspace_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspace"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "client_event" ADD CONSTRAINT "client_event_client_id_client_id_fk" FOREIGN KEY ("client_id") REFERENCES "public"."client"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "client_run" ADD CONSTRAINT "client_run_workspace_id_workspace_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspace"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "client_workspace" ON "client" USING btree ("workspace_id");--> statement-breakpoint
CREATE UNIQUE INDEX "client_domain" ON "client" USING btree ("workspace_id","domain");--> statement-breakpoint
CREATE INDEX "client_event_client" ON "client_event" USING btree ("client_id");--> statement-breakpoint
CREATE INDEX "client_run_workspace" ON "client_run" USING btree ("workspace_id","created_at");