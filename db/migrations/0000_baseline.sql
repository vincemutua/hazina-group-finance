CREATE TYPE "public"."account_type" AS ENUM('phone', 'cash', 'till');--> statement-breakpoint
CREATE TYPE "public"."activity_kind" AS ENUM('registration', 'activity');--> statement-breakpoint
CREATE TYPE "public"."activity_status" AS ENUM('open', 'closed');--> statement-breakpoint
CREATE TYPE "public"."category_kind" AS ENUM('income', 'expense', 'transfer');--> statement-breakpoint
CREATE TYPE "public"."channel" AS ENUM('send_money', 'pochi', 'paybill', 'buy_goods', 'cash');--> statement-breakpoint
CREATE TYPE "public"."direction" AS ENUM('in', 'out');--> statement-breakpoint
CREATE TYPE "public"."participant_status" AS ENUM('expected', 'confirmed', 'withdrawn');--> statement-breakpoint
CREATE TYPE "public"."payer_type" AS ENUM('member', 'guardian', 'both');--> statement-breakpoint
CREATE TYPE "public"."relationship" AS ENUM('self', 'parent', 'guardian', 'sibling', 'other');--> statement-breakpoint
CREATE TYPE "public"."service_basis" AS ENUM('per_member', 'total');--> statement-breakpoint
CREATE TYPE "public"."transaction_status" AS ENUM('unsorted', 'sorted', 'not_group');--> statement-breakpoint
CREATE TYPE "public"."transaction_type" AS ENUM('payment_in', 'church_support', 'cost', 'fee', 'pochi_movement', 'fuliza', 'cash_deposit', 'other');--> statement-breakpoint
CREATE TYPE "public"."wallet" AS ENUM('mpesa', 'pochi', 'cash');--> statement-breakpoint
CREATE TABLE "accounts" (
	"id" serial PRIMARY KEY NOT NULL,
	"slug" text NOT NULL,
	"name" text NOT NULL,
	"type" "account_type" NOT NULL,
	"detail" text,
	"opening_balance" bigint DEFAULT 0 NOT NULL,
	"opening_date" date,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "accounts_slug_unique" UNIQUE("slug")
);
--> statement-breakpoint
ALTER TABLE "accounts" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "activities" (
	"id" serial PRIMARY KEY NOT NULL,
	"kind" "activity_kind" DEFAULT 'activity' NOT NULL,
	"name" text NOT NULL,
	"venue" text,
	"fee_per_member" bigint NOT NULL,
	"expected_headcount" integer,
	"church_support_amount" bigint DEFAULT 0 NOT NULL,
	"activity_date" date NOT NULL,
	"collection_start" date NOT NULL,
	"deadline" date NOT NULL,
	"status" "activity_status" DEFAULT 'open' NOT NULL,
	"closed_at" timestamp with time zone,
	"result_to_kitty" bigint,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "activities_fee_positive" CHECK ("activities"."fee_per_member" > 0),
	CONSTRAINT "activities_headcount_positive" CHECK ("activities"."expected_headcount" IS NULL OR "activities"."expected_headcount" > 0),
	CONSTRAINT "activities_support_not_negative" CHECK ("activities"."church_support_amount" >= 0),
	CONSTRAINT "activities_deadline_after_start" CHECK ("activities"."deadline" >= "activities"."collection_start"),
	CONSTRAINT "activities_closed_has_result" CHECK (("activities"."status" = 'open') = ("activities"."closed_at" IS NULL))
);
--> statement-breakpoint
ALTER TABLE "activities" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "activity_participants" (
	"activity_id" integer NOT NULL,
	"member_id" integer NOT NULL,
	"status" "participant_status" DEFAULT 'expected' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "activity_participants_activity_id_member_id_pk" PRIMARY KEY("activity_id","member_id")
);
--> statement-breakpoint
ALTER TABLE "activity_participants" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "activity_services" (
	"id" serial PRIMARY KEY NOT NULL,
	"activity_id" integer NOT NULL,
	"name" text NOT NULL,
	"basis" "service_basis" NOT NULL,
	"planned_amount" bigint NOT NULL,
	CONSTRAINT "activity_services_amount_positive" CHECK ("activity_services"."planned_amount" > 0)
);
--> statement-breakpoint
ALTER TABLE "activity_services" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "allocations" (
	"id" serial PRIMARY KEY NOT NULL,
	"transaction_id" integer NOT NULL,
	"member_id" integer,
	"activity_id" integer,
	"activity_service_id" integer,
	"category_id" integer NOT NULL,
	"amount" bigint NOT NULL,
	"is_late" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "allocations_amount_positive" CHECK ("allocations"."amount" > 0)
);
--> statement-breakpoint
ALTER TABLE "allocations" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "app_meta" (
	"key" text PRIMARY KEY NOT NULL,
	"value" text NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "app_meta" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "cash_deposits" (
	"deposit_transaction_id" integer NOT NULL,
	"cash_transaction_id" integer NOT NULL,
	CONSTRAINT "cash_deposits_deposit_transaction_id_cash_transaction_id_pk" PRIMARY KEY("deposit_transaction_id","cash_transaction_id")
);
--> statement-breakpoint
ALTER TABLE "cash_deposits" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "categories" (
	"id" serial PRIMARY KEY NOT NULL,
	"slug" text NOT NULL,
	"name" text NOT NULL,
	"kind" "category_kind" NOT NULL,
	"kitty" boolean DEFAULT false NOT NULL,
	"sort_order" integer DEFAULT 0 NOT NULL,
	CONSTRAINT "categories_slug_unique" UNIQUE("slug")
);
--> statement-breakpoint
ALTER TABLE "categories" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "members" (
	"id" serial PRIMARY KEY NOT NULL,
	"full_name" text NOT NULL,
	"phone" text,
	"payer_id" integer,
	"active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "members" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "payees" (
	"id" serial PRIMARY KEY NOT NULL,
	"display_name" text NOT NULL,
	"normalized_name" text NOT NULL,
	"channel" "channel" NOT NULL,
	"number_masked" text DEFAULT '' NOT NULL,
	"default_service" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "payees" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "payer_members" (
	"payer_id" integer NOT NULL,
	"member_id" integer NOT NULL,
	"relationship" "relationship",
	"times_confirmed" integer DEFAULT 0 NOT NULL,
	"last_confirmed_at" timestamp with time zone,
	CONSTRAINT "payer_members_payer_id_member_id_pk" PRIMARY KEY("payer_id","member_id")
);
--> statement-breakpoint
ALTER TABLE "payer_members" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "payers" (
	"id" serial PRIMARY KEY NOT NULL,
	"display_name" text NOT NULL,
	"normalized_name" text NOT NULL,
	"phone_masked" text DEFAULT '' NOT NULL,
	"type" "payer_type",
	"name_variants" text[] DEFAULT '{}'::text[] NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "payers" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "statement_imports" (
	"id" serial PRIMARY KEY NOT NULL,
	"account_id" integer NOT NULL,
	"file_name" text NOT NULL,
	"period_start" date NOT NULL,
	"period_end" date NOT NULL,
	"imported_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "statement_imports" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "transactions" (
	"id" serial PRIMARY KEY NOT NULL,
	"account_id" integer NOT NULL,
	"import_id" integer,
	"mpesa_receipt" text,
	"wallet" "wallet" NOT NULL,
	"occurred_at" timestamp with time zone NOT NULL,
	"direction" "direction" NOT NULL,
	"amount" bigint NOT NULL,
	"balance_after" bigint,
	"counterparty_name" text,
	"counterparty_phone_masked" text,
	"details_raw" text,
	"type" "transaction_type" NOT NULL,
	"channel" "channel",
	"payer_id" integer,
	"payee_id" integer,
	"parent_transaction_id" integer,
	"status" "transaction_status" DEFAULT 'unsorted' NOT NULL,
	"note" text,
	"sorted_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "transactions_amount_positive" CHECK ("transactions"."amount" > 0)
);
--> statement-breakpoint
ALTER TABLE "transactions" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "activity_participants" ADD CONSTRAINT "activity_participants_activity_id_activities_id_fk" FOREIGN KEY ("activity_id") REFERENCES "public"."activities"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "activity_participants" ADD CONSTRAINT "activity_participants_member_id_members_id_fk" FOREIGN KEY ("member_id") REFERENCES "public"."members"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "activity_services" ADD CONSTRAINT "activity_services_activity_id_activities_id_fk" FOREIGN KEY ("activity_id") REFERENCES "public"."activities"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "allocations" ADD CONSTRAINT "allocations_transaction_id_transactions_id_fk" FOREIGN KEY ("transaction_id") REFERENCES "public"."transactions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "allocations" ADD CONSTRAINT "allocations_member_id_members_id_fk" FOREIGN KEY ("member_id") REFERENCES "public"."members"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "allocations" ADD CONSTRAINT "allocations_activity_id_activities_id_fk" FOREIGN KEY ("activity_id") REFERENCES "public"."activities"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "allocations" ADD CONSTRAINT "allocations_activity_service_id_activity_services_id_fk" FOREIGN KEY ("activity_service_id") REFERENCES "public"."activity_services"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "allocations" ADD CONSTRAINT "allocations_category_id_categories_id_fk" FOREIGN KEY ("category_id") REFERENCES "public"."categories"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "cash_deposits" ADD CONSTRAINT "cash_deposits_deposit_transaction_id_transactions_id_fk" FOREIGN KEY ("deposit_transaction_id") REFERENCES "public"."transactions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "cash_deposits" ADD CONSTRAINT "cash_deposits_cash_transaction_id_transactions_id_fk" FOREIGN KEY ("cash_transaction_id") REFERENCES "public"."transactions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "members" ADD CONSTRAINT "members_payer_id_payers_id_fk" FOREIGN KEY ("payer_id") REFERENCES "public"."payers"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payer_members" ADD CONSTRAINT "payer_members_payer_id_payers_id_fk" FOREIGN KEY ("payer_id") REFERENCES "public"."payers"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payer_members" ADD CONSTRAINT "payer_members_member_id_members_id_fk" FOREIGN KEY ("member_id") REFERENCES "public"."members"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "statement_imports" ADD CONSTRAINT "statement_imports_account_id_accounts_id_fk" FOREIGN KEY ("account_id") REFERENCES "public"."accounts"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "transactions" ADD CONSTRAINT "transactions_account_id_accounts_id_fk" FOREIGN KEY ("account_id") REFERENCES "public"."accounts"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "transactions" ADD CONSTRAINT "transactions_import_id_statement_imports_id_fk" FOREIGN KEY ("import_id") REFERENCES "public"."statement_imports"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "transactions" ADD CONSTRAINT "transactions_payer_id_payers_id_fk" FOREIGN KEY ("payer_id") REFERENCES "public"."payers"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "transactions" ADD CONSTRAINT "transactions_payee_id_payees_id_fk" FOREIGN KEY ("payee_id") REFERENCES "public"."payees"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "activities_date_idx" ON "activities" USING btree ("activity_date");--> statement-breakpoint
CREATE INDEX "activity_services_activity_idx" ON "activity_services" USING btree ("activity_id");--> statement-breakpoint
CREATE INDEX "allocations_transaction_idx" ON "allocations" USING btree ("transaction_id");--> statement-breakpoint
CREATE INDEX "allocations_member_idx" ON "allocations" USING btree ("member_id");--> statement-breakpoint
CREATE INDEX "allocations_activity_idx" ON "allocations" USING btree ("activity_id");--> statement-breakpoint
CREATE UNIQUE INDEX "cash_deposits_cash_once_idx" ON "cash_deposits" USING btree ("cash_transaction_id");--> statement-breakpoint
CREATE INDEX "members_full_name_idx" ON "members" USING btree ("full_name");--> statement-breakpoint
CREATE UNIQUE INDEX "payees_identity_idx" ON "payees" USING btree ("normalized_name","channel","number_masked");--> statement-breakpoint
CREATE UNIQUE INDEX "payers_identity_idx" ON "payers" USING btree ("normalized_name","phone_masked");--> statement-breakpoint
CREATE UNIQUE INDEX "transactions_dedupe_idx" ON "transactions" USING btree ("mpesa_receipt","type","amount","direction");--> statement-breakpoint
CREATE INDEX "transactions_status_idx" ON "transactions" USING btree ("status","occurred_at");--> statement-breakpoint
CREATE INDEX "transactions_account_time_idx" ON "transactions" USING btree ("account_id","occurred_at");--> statement-breakpoint
CREATE INDEX "transactions_parent_idx" ON "transactions" USING btree ("parent_transaction_id");--> statement-breakpoint
-- Reference data every environment needs (not demo data): the accounts and the categories.
INSERT INTO "accounts" ("slug", "name", "type", "detail") VALUES
  ('wallet', 'Group wallet', 'phone', 'Dedicated M-PESA line'),
  ('cash', 'Cash on hand', 'cash', 'Recorded, then deposited to the group wallet');--> statement-breakpoint
INSERT INTO "categories" ("slug", "name", "kind", "kitty", "sort_order") VALUES
  ('registration', 'Registration', 'income', false, 0),
  ('activity', 'Activity payment', 'income', false, 1),
  ('church-support', 'Church support', 'income', true, 2),
  ('donation', 'Donation', 'income', true, 3),
  ('other-income', 'Other income', 'income', true, 4),
  ('activity-costs', 'Activity costs', 'expense', false, 10),
  ('fees', 'M-PESA fees', 'expense', true, 11),
  ('welfare', 'Welfare and gifts', 'expense', true, 12),
  ('supplies', 'Supplies', 'expense', true, 13),
  ('church-events', 'Church events', 'expense', true, 14),
  ('other-expense', 'Other expenses', 'expense', true, 15),
  ('refund', 'Refund', 'expense', false, 16),
  ('cash-deposit', 'Cash deposit', 'transfer', false, 20),
  ('internal', 'Internal movement', 'transfer', false, 21);
