CREATE TYPE "public"."entry_source" AS ENUM('manual', 'sms_paste', 'csv_import');--> statement-breakpoint
CREATE TABLE "balance_checks" (
	"id" serial PRIMARY KEY NOT NULL,
	"account_id" integer NOT NULL,
	"checked_at" timestamp with time zone NOT NULL,
	"actual_balance" bigint NOT NULL,
	"calculated_balance" bigint NOT NULL,
	"difference" bigint NOT NULL,
	"note" text,
	"resolved" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "balance_checks" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "transactions" ADD COLUMN "source" "entry_source" DEFAULT 'manual' NOT NULL;--> statement-breakpoint
ALTER TABLE "balance_checks" ADD CONSTRAINT "balance_checks_account_id_accounts_id_fk" FOREIGN KEY ("account_id") REFERENCES "public"."accounts"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "balance_checks_account_time_idx" ON "balance_checks" USING btree ("account_id","checked_at");--> statement-breakpoint
ALTER TABLE "transactions" ADD CONSTRAINT "transactions_receipt_required" CHECK ("transactions"."wallet" = 'cash' OR "transactions"."mpesa_receipt" IS NOT NULL);