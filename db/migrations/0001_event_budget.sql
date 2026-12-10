CREATE TABLE "event_budget" (
	"id" serial PRIMARY KEY NOT NULL,
	"event_id" integer NOT NULL,
	"item" text NOT NULL,
	"amount" integer NOT NULL,
	"position" integer DEFAULT 0 NOT NULL
);
--> statement-breakpoint
ALTER TABLE "event_budget" ADD CONSTRAINT "event_budget_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."events"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "event_budget_event_idx" ON "event_budget" USING btree ("event_id");--> statement-breakpoint
ALTER TABLE "event_budget" ENABLE ROW LEVEL SECURITY;
