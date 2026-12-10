CREATE TYPE "public"."event_state" AS ENUM('active', 'postponed', 'cancelled');--> statement-breakpoint
CREATE TYPE "public"."event_type" AS ENUM('registration', 'event', 'collection');--> statement-breakpoint
CREATE TYPE "public"."pay_method" AS ENUM('mpesa', 'cash');--> statement-breakpoint
CREATE TYPE "public"."payment_purpose" AS ENUM('registration', 'event', 'collection', 'donation', 'church');--> statement-breakpoint
CREATE TYPE "public"."person_role" AS ENUM('member', 'patron', 'matron');--> statement-breakpoint
CREATE TABLE "app_meta" (
	"key" text PRIMARY KEY NOT NULL,
	"value" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "balance_checks" (
	"id" serial PRIMARY KEY NOT NULL,
	"month" text NOT NULL,
	"checked_at" timestamp with time zone NOT NULL,
	"actual_balance" integer NOT NULL,
	"hazina_balance" integer NOT NULL,
	"difference" integer NOT NULL,
	"note" text
);
--> statement-breakpoint
CREATE TABLE "cash_deposits" (
	"id" serial PRIMARY KEY NOT NULL,
	"amount" integer NOT NULL,
	"deposited_at" timestamp with time zone NOT NULL,
	"mpesa_ref" text,
	"note" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "events" (
	"id" serial PRIMARY KEY NOT NULL,
	"type" "event_type" NOT NULL,
	"name" text NOT NULL,
	"venue" text,
	"event_date" date NOT NULL,
	"original_date" date,
	"amount_per_person" integer NOT NULL,
	"state" "event_state" DEFAULT 'active' NOT NULL,
	"closed_at" timestamp with time zone,
	"kitty_before" integer,
	"kitty_after" integer,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "monthly_reports" (
	"month" text PRIMARY KEY NOT NULL,
	"generated_at" timestamp with time zone NOT NULL,
	"data" jsonb NOT NULL
);
--> statement-breakpoint
CREATE TABLE "out_breakdown" (
	"id" serial PRIMARY KEY NOT NULL,
	"payment_out_id" integer NOT NULL,
	"item" text NOT NULL,
	"provider" text,
	"amount" integer NOT NULL,
	"position" integer DEFAULT 0 NOT NULL
);
--> statement-breakpoint
CREATE TABLE "payment_members" (
	"id" serial PRIMARY KEY NOT NULL,
	"payment_id" integer NOT NULL,
	"person_id" integer NOT NULL,
	"amount" integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE "payments_in" (
	"id" serial PRIMARY KEY NOT NULL,
	"method" "pay_method" NOT NULL,
	"mpesa_ref" text,
	"payer_name" text NOT NULL,
	"phone_masked" text,
	"amount" integer NOT NULL,
	"paid_at" timestamp with time zone NOT NULL,
	"third_party" boolean DEFAULT false NOT NULL,
	"purpose" "payment_purpose" NOT NULL,
	"event_id" integer,
	"deposit_id" integer,
	"note" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "payments_out" (
	"id" serial PRIMARY KEY NOT NULL,
	"method" "pay_method" NOT NULL,
	"mpesa_ref" text,
	"recipient_name" text NOT NULL,
	"phone_masked" text,
	"amount" integer NOT NULL,
	"fee" integer DEFAULT 0 NOT NULL,
	"paid_at" timestamp with time zone NOT NULL,
	"through_person" boolean DEFAULT false NOT NULL,
	"event_id" integer,
	"note" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "people" (
	"id" serial PRIMARY KEY NOT NULL,
	"full_name" text NOT NULL,
	"name_key" text NOT NULL,
	"role" "person_role" DEFAULT 'member' NOT NULL,
	"member_since" date,
	"phone_masked" text,
	"active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "providers" (
	"id" serial PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"name_key" text NOT NULL,
	"usual_item" text NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "providers_name_key_unique" UNIQUE("name_key")
);
--> statement-breakpoint
ALTER TABLE "out_breakdown" ADD CONSTRAINT "out_breakdown_payment_out_id_payments_out_id_fk" FOREIGN KEY ("payment_out_id") REFERENCES "public"."payments_out"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payment_members" ADD CONSTRAINT "payment_members_payment_id_payments_in_id_fk" FOREIGN KEY ("payment_id") REFERENCES "public"."payments_in"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payment_members" ADD CONSTRAINT "payment_members_person_id_people_id_fk" FOREIGN KEY ("person_id") REFERENCES "public"."people"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payments_in" ADD CONSTRAINT "payments_in_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."events"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payments_in" ADD CONSTRAINT "payments_in_deposit_id_cash_deposits_id_fk" FOREIGN KEY ("deposit_id") REFERENCES "public"."cash_deposits"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payments_out" ADD CONSTRAINT "payments_out_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."events"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "balance_checks_month_idx" ON "balance_checks" USING btree ("month");--> statement-breakpoint
CREATE UNIQUE INDEX "cash_deposits_ref_idx" ON "cash_deposits" USING btree ("mpesa_ref") WHERE "cash_deposits"."mpesa_ref" IS NOT NULL;--> statement-breakpoint
CREATE INDEX "events_date_idx" ON "events" USING btree ("event_date");--> statement-breakpoint
CREATE INDEX "out_breakdown_payment_idx" ON "out_breakdown" USING btree ("payment_out_id");--> statement-breakpoint
CREATE UNIQUE INDEX "payment_members_unique_idx" ON "payment_members" USING btree ("payment_id","person_id");--> statement-breakpoint
CREATE INDEX "payment_members_person_idx" ON "payment_members" USING btree ("person_id");--> statement-breakpoint
CREATE UNIQUE INDEX "payments_in_ref_idx" ON "payments_in" USING btree ("mpesa_ref") WHERE "payments_in"."mpesa_ref" IS NOT NULL;--> statement-breakpoint
CREATE INDEX "payments_in_paid_at_idx" ON "payments_in" USING btree ("paid_at");--> statement-breakpoint
CREATE INDEX "payments_in_event_idx" ON "payments_in" USING btree ("event_id");--> statement-breakpoint
CREATE UNIQUE INDEX "payments_out_ref_idx" ON "payments_out" USING btree ("mpesa_ref") WHERE "payments_out"."mpesa_ref" IS NOT NULL;--> statement-breakpoint
CREATE INDEX "payments_out_paid_at_idx" ON "payments_out" USING btree ("paid_at");--> statement-breakpoint
CREATE INDEX "payments_out_event_idx" ON "payments_out" USING btree ("event_id");--> statement-breakpoint
CREATE INDEX "people_name_key_idx" ON "people" USING btree ("name_key");--> statement-breakpoint
-- Supabase serves the public schema through its API with the publishable key. Hazina reads the
-- database only from the server (DATABASE_URL), so every table has RLS on and no policies:
-- the API can't read or write anything.
ALTER TABLE "app_meta" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "balance_checks" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "cash_deposits" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "events" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "monthly_reports" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "out_breakdown" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "payment_members" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "payments_in" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "payments_out" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "people" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "providers" ENABLE ROW LEVEL SECURITY;
