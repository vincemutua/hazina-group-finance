ALTER TABLE "activity_services" ADD COLUMN "note" text;--> statement-breakpoint
ALTER TABLE "activity_services" ADD COLUMN "supplier" text;--> statement-breakpoint
ALTER TABLE "activity_services" ADD COLUMN "position" integer DEFAULT 0 NOT NULL;