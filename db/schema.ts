// Drizzle schema (docs/requirements.md §8).
// Every table has RLS on with no policies, so Supabase's public Data API cannot read
// them. The app connects as the database owner (DATABASE_URL), which bypasses RLS.
// Money is always integer cents (bigint, read as a JS number: safe up to ~Ksh 90 trillion).
// Timestamps are stored in UTC (timestamptz) and shown in East Africa Time.
//
// Store events, calculate totals: balances, the kitty, Paid / Owing and surpluses are worked
// out from transactions and allocations (lib/services), never stored as running figures.
// The one exception is activities.result_to_kitty: the surplus or shortfall fixed at the
// moment an activity is closed.

import { relations, sql } from "drizzle-orm";
import {
  bigint,
  boolean,
  check,
  date,
  index,
  integer,
  pgEnum,
  pgTable,
  primaryKey,
  serial,
  text,
  timestamp,
  uniqueIndex,
} from "drizzle-orm/pg-core";

const cents = (name: string) => bigint(name, { mode: "number" });
const createdAt = () => timestamp("created_at", { withTimezone: true }).notNull().defaultNow();

export const accountType = pgEnum("account_type", ["phone", "cash", "till"]);
export const wallet = pgEnum("wallet", ["mpesa", "pochi", "cash"]);
export const direction = pgEnum("direction", ["in", "out"]);
/** How a statement row (or a manual entry) is treated: requirements §5.2. */
export const transactionType = pgEnum("transaction_type", [
  "payment_in",
  "church_support",
  "cost",
  "fee",
  "pochi_movement",
  "fuliza",
  "cash_deposit",
  "other",
]);
export const transactionStatus = pgEnum("transaction_status", ["unsorted", "sorted", "not_group"]);
/** How an entry got into Hazina (§8): typed, filled from a pasted SMS, or a spreadsheet backfill. */
export const entrySource = pgEnum("entry_source", ["manual", "sms_paste", "csv_import"]);
/** How money went out. */
export const channel = pgEnum("channel", ["send_money", "pochi", "paybill", "buy_goods", "cash"]);
export const payerType = pgEnum("payer_type", ["member", "guardian", "both"]);
export const relationship = pgEnum("relationship", ["self", "parent", "guardian", "sibling", "other"]);
export const categoryKind = pgEnum("category_kind", ["income", "expense", "transfer"]);
export const activityKind = pgEnum("activity_kind", ["registration", "activity"]);
export const activityStatus = pgEnum("activity_status", ["open", "closed"]);
export const serviceBasis = pgEnum("service_basis", ["per_member", "total"]);
export const participantStatus = pgEnum("participant_status", ["expected", "confirmed", "withdrawn"]);

/** Where money is held: the group wallet (a dedicated M-PESA line) and cash on hand. Later a Till. */
export const accounts = pgTable("accounts", {
  id: serial("id").primaryKey(),
  slug: text("slug").notNull().unique(), // "wallet" | "cash" (later "till")
  name: text("name").notNull(),
  type: accountType("type").notNull(),
  detail: text("detail"),
  /** Balance on the day Hazina starts keeping the books (0 for a fresh start). */
  openingBalance: cents("opening_balance").notNull().default(0),
  openingDate: date("opening_date"),
  createdAt: createdAt(),
}).enableRLS();

/**
 * What an allocation is for. Activity payments take their category from the activity's kind;
 * `kitty` marks the categories used for money with no activity (into or out of the kitty).
 */
export const categories = pgTable("categories", {
  id: serial("id").primaryKey(),
  slug: text("slug").notNull().unique(),
  name: text("name").notNull(),
  kind: categoryKind("kind").notNull(),
  kitty: boolean("kitty").notNull().default(false),
  sortOrder: integer("sort_order").notNull().default(0),
}).enableRLS();

/**
 * A person who sends money: a member paying for themselves, a guardian, or both.
 * Identified by their normalised M-PESA name plus the visible part of their phone number,
 * so two different "JOHN KAMAU"s with different phones stay separate.
 */
export const payers = pgTable(
  "payers",
  {
    id: serial("id").primaryKey(),
    displayName: text("display_name").notNull(),
    normalizedName: text("normalized_name").notNull(),
    phoneMasked: text("phone_masked").notNull().default(""),
    type: payerType("type"),
    nameVariants: text("name_variants").array().notNull().default(sql`'{}'::text[]`),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex("payers_identity_idx").on(t.normalizedName, t.phoneMasked)],
).enableRLS();

export const members = pgTable(
  "members",
  {
    id: serial("id").primaryKey(),
    fullName: text("full_name").notNull(),
    phone: text("phone"),
    /** The member's own payer record, when they pay for themselves. */
    payerId: integer("payer_id").references(() => payers.id, { onDelete: "set null" }),
    active: boolean("active").notNull().default(true),
    createdAt: createdAt(),
  },
  (t) => [index("members_full_name_idx").on(t.fullName)],
).enableRLS();

/** Remembered payer -> member links, strengthened each time the treasurer confirms one. */
export const payerMembers = pgTable(
  "payer_members",
  {
    payerId: integer("payer_id")
      .notNull()
      .references(() => payers.id, { onDelete: "cascade" }),
    memberId: integer("member_id")
      .notNull()
      .references(() => members.id, { onDelete: "cascade" }),
    relationship: relationship("relationship"),
    timesConfirmed: integer("times_confirmed").notNull().default(0),
    lastConfirmedAt: timestamp("last_confirmed_at", { withTimezone: true }),
  },
  (t) => [primaryKey({ columns: [t.payerId, t.memberId] })],
).enableRLS();

/** Who money is paid to, remembered so the next cost to them sorts itself. */
export const payees = pgTable(
  "payees",
  {
    id: serial("id").primaryKey(),
    displayName: text("display_name").notNull(),
    normalizedName: text("normalized_name").notNull(),
    channel: channel("channel").notNull(),
    numberMasked: text("number_masked").notNull().default(""),
    defaultService: text("default_service"),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex("payees_identity_idx").on(t.normalizedName, t.channel, t.numberMasked)],
).enableRLS();

/**
 * An activity (or the yearly registration). The fee is the same for every member and is
 * locked once collection starts. "Planned" = open with collection not started yet.
 */
export const activities = pgTable(
  "activities",
  {
    id: serial("id").primaryKey(),
    kind: activityKind("kind").notNull().default("activity"),
    name: text("name").notNull(),
    venue: text("venue"),
    feePerMember: cents("fee_per_member").notNull(),
    expectedHeadcount: integer("expected_headcount"),
    /** Church support promised for the activity (planning figure; what arrives is a transaction). */
    churchSupportAmount: cents("church_support_amount").notNull().default(0),
    activityDate: date("activity_date").notNull(),
    collectionStart: date("collection_start").notNull(),
    deadline: date("deadline").notNull(),
    status: activityStatus("status").notNull().default("open"),
    closedAt: timestamp("closed_at", { withTimezone: true }),
    /** Fixed at closing: surplus (+) moved to the kitty, or shortfall (−) drawn from it. */
    resultToKitty: cents("result_to_kitty"),
    createdAt: createdAt(),
  },
  (t) => [
    check("activities_fee_positive", sql`${t.feePerMember} > 0`),
    check("activities_headcount_positive", sql`${t.expectedHeadcount} IS NULL OR ${t.expectedHeadcount} > 0`),
    check("activities_support_not_negative", sql`${t.churchSupportAmount} >= 0`),
    check("activities_deadline_after_start", sql`${t.deadline} >= ${t.collectionStart}`),
    check("activities_closed_has_result", sql`(${t.status} = 'open') = (${t.closedAt} IS NULL)`),
    index("activities_date_idx").on(t.activityDate),
  ],
).enableRLS();

/** Budget items: an amount per person (× expected headcount) or a fixed total. Edited in place, so linked costs stay linked. */
export const activityServices = pgTable(
  "activity_services",
  {
    id: serial("id").primaryKey(),
    activityId: integer("activity_id")
      .notNull()
      .references(() => activities.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    basis: serviceBasis("basis").notNull(),
    /** Per person (× expected headcount) or the fixed total, depending on basis. */
    plannedAmount: cents("planned_amount").notNull(),
    /** A short detail written beside the item, e.g. "3 crates". */
    note: text("note"),
    /** Who is expected to provide it. Reference only: payments usually go through the organising secretary. */
    supplier: text("supplier"),
    /** Order as the treasurer entered the items. */
    position: integer("position").notNull().default(0),
  },
  (t) => [
    check("activity_services_amount_positive", sql`${t.plannedAmount} > 0`),
    index("activity_services_activity_idx").on(t.activityId),
  ],
).enableRLS();

/** Who is expected to pay for an activity: everyone who has paid, plus anyone added as expected. */
export const activityParticipants = pgTable(
  "activity_participants",
  {
    activityId: integer("activity_id")
      .notNull()
      .references(() => activities.id, { onDelete: "cascade" }),
    memberId: integer("member_id")
      .notNull()
      .references(() => members.id, { onDelete: "cascade" }),
    status: participantStatus("status").notNull().default("expected"),
    createdAt: createdAt(),
  },
  (t) => [primaryKey({ columns: [t.activityId, t.memberId] })],
).enableRLS();

export const statementImports = pgTable("statement_imports", {
  id: serial("id").primaryKey(),
  accountId: integer("account_id")
    .notNull()
    .references(() => accounts.id),
  fileName: text("file_name").notNull(),
  periodStart: date("period_start").notNull(),
  periodEnd: date("period_end").notNull(),
  importedAt: timestamp("imported_at", { withTimezone: true }).notNull().defaultNow(),
}).enableRLS();

/**
 * One M-PESA statement row, or one manual entry (cash, a payment typed in, an expense).
 * The receipt is not unique on its own: a transfer and its charge share one (§5.3).
 */
export const transactions = pgTable(
  "transactions",
  {
    id: serial("id").primaryKey(),
    accountId: integer("account_id")
      .notNull()
      .references(() => accounts.id),
    importId: integer("import_id").references(() => statementImports.id, { onDelete: "set null" }),
    mpesaReceipt: text("mpesa_receipt"),
    wallet: wallet("wallet").notNull(),
    occurredAt: timestamp("occurred_at", { withTimezone: true }).notNull(),
    direction: direction("direction").notNull(),
    amount: cents("amount").notNull(),
    balanceAfter: cents("balance_after"),
    counterpartyName: text("counterparty_name"),
    counterpartyPhoneMasked: text("counterparty_phone_masked"),
    detailsRaw: text("details_raw"),
    type: transactionType("type").notNull(),
    channel: channel("channel"),
    payerId: integer("payer_id").references(() => payers.id, { onDelete: "set null" }),
    payeeId: integer("payee_id").references(() => payees.id, { onDelete: "set null" }),
    /** A fee points to the transfer it was charged on. */
    parentTransactionId: integer("parent_transaction_id"),
    status: transactionStatus("status").notNull().default("unsorted"),
    source: entrySource("source").notNull().default("manual"),
    note: text("note"),
    sortedAt: timestamp("sorted_at", { withTimezone: true }),
    createdAt: createdAt(),
  },
  (t) => [
    check("transactions_amount_positive", sql`${t.amount} > 0`),
    // §10.1b: every M-PESA entry carries its receipt number; only cash has none.
    check("transactions_receipt_required", sql`${t.wallet} = 'cash' OR ${t.mpesaReceipt} IS NOT NULL`),
    // Duplicate rule (§5.3): receipt + type + amount + direction. Cash entries have no receipt.
    uniqueIndex("transactions_dedupe_idx").on(t.mpesaReceipt, t.type, t.amount, t.direction),
    index("transactions_status_idx").on(t.status, t.occurredAt),
    index("transactions_account_time_idx").on(t.accountId, t.occurredAt),
    index("transactions_parent_idx").on(t.parentTransactionId),
  ],
).enableRLS();

/**
 * A piece of a transaction: amount -> member and/or activity (and service, for costs), under a
 * category. A transaction's allocations add up to its amount (enforced by the services).
 */
export const allocations = pgTable(
  "allocations",
  {
    id: serial("id").primaryKey(),
    transactionId: integer("transaction_id")
      .notNull()
      .references(() => transactions.id, { onDelete: "cascade" }),
    memberId: integer("member_id").references(() => members.id, { onDelete: "set null" }),
    activityId: integer("activity_id").references(() => activities.id, { onDelete: "restrict" }),
    activityServiceId: integer("activity_service_id").references(() => activityServices.id, { onDelete: "set null" }),
    categoryId: integer("category_id")
      .notNull()
      .references(() => categories.id),
    amount: cents("amount").notNull(),
    /** Paid after the activity's deadline: still counts, shown as Late. */
    isLate: boolean("is_late").notNull().default(false),
    createdAt: createdAt(),
  },
  (t) => [
    check("allocations_amount_positive", sql`${t.amount} > 0`),
    index("allocations_transaction_idx").on(t.transactionId),
    index("allocations_member_idx").on(t.memberId),
    index("allocations_activity_idx").on(t.activityId),
  ],
).enableRLS();

/** Links cash entries to the M-PESA deposit that covers them. A deposit is a transfer, never income. */
export const cashDeposits = pgTable(
  "cash_deposits",
  {
    depositTransactionId: integer("deposit_transaction_id")
      .notNull()
      .references(() => transactions.id, { onDelete: "cascade" }),
    cashTransactionId: integer("cash_transaction_id")
      .notNull()
      .references(() => transactions.id, { onDelete: "cascade" }),
  },
  (t) => [
    primaryKey({ columns: [t.depositTransactionId, t.cashTransactionId] }),
    uniqueIndex("cash_deposits_cash_once_idx").on(t.cashTransactionId),
  ],
).enableRLS();

/**
 * Monthly balance check (§10.1c): the treasurer types the real balance (M-PESA app or last SMS,
 * or the cash counted) and Hazina stores it next to its own calculated balance at that moment.
 */
export const balanceChecks = pgTable(
  "balance_checks",
  {
    id: serial("id").primaryKey(),
    accountId: integer("account_id")
      .notNull()
      .references(() => accounts.id),
    /** The moment the real balance was read. */
    checkedAt: timestamp("checked_at", { withTimezone: true }).notNull(),
    actualBalance: cents("actual_balance").notNull(),
    calculatedBalance: cents("calculated_balance").notNull(),
    /** actual − calculated: negative means Hazina has more than the real balance (something out is missing). */
    difference: cents("difference").notNull(),
    note: text("note"),
    resolved: boolean("resolved").notNull().default(false),
    createdAt: createdAt(),
  },
  (t) => [index("balance_checks_account_time_idx").on(t.accountId, t.checkedAt)],
).enableRLS();

/** Small key/value facts about this database, e.g. that it holds demo data. */
export const appMeta = pgTable("app_meta", {
  key: text("key").primaryKey(),
  value: text("value").notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
}).enableRLS();

// ---- Relations (for the relational query API) ----

export const accountsRelations = relations(accounts, ({ many }) => ({ transactions: many(transactions) }));

export const transactionsRelations = relations(transactions, ({ one, many }) => ({
  account: one(accounts, { fields: [transactions.accountId], references: [accounts.id] }),
  payer: one(payers, { fields: [transactions.payerId], references: [payers.id] }),
  payee: one(payees, { fields: [transactions.payeeId], references: [payees.id] }),
  allocations: many(allocations),
}));

export const allocationsRelations = relations(allocations, ({ one }) => ({
  transaction: one(transactions, { fields: [allocations.transactionId], references: [transactions.id] }),
  member: one(members, { fields: [allocations.memberId], references: [members.id] }),
  activity: one(activities, { fields: [allocations.activityId], references: [activities.id] }),
  service: one(activityServices, { fields: [allocations.activityServiceId], references: [activityServices.id] }),
  category: one(categories, { fields: [allocations.categoryId], references: [categories.id] }),
}));

export const membersRelations = relations(members, ({ many }) => ({
  allocations: many(allocations),
  payerLinks: many(payerMembers),
}));

export const payersRelations = relations(payers, ({ many }) => ({
  transactions: many(transactions),
  memberLinks: many(payerMembers),
}));

export const payerMembersRelations = relations(payerMembers, ({ one }) => ({
  payer: one(payers, { fields: [payerMembers.payerId], references: [payers.id] }),
  member: one(members, { fields: [payerMembers.memberId], references: [members.id] }),
}));

export const activitiesRelations = relations(activities, ({ many }) => ({
  allocations: many(allocations),
  services: many(activityServices),
  participants: many(activityParticipants),
}));

export const activityServicesRelations = relations(activityServices, ({ one }) => ({
  activity: one(activities, { fields: [activityServices.activityId], references: [activities.id] }),
}));

export const categoriesRelations = relations(categories, ({ many }) => ({ allocations: many(allocations) }));

export type Transaction = typeof transactions.$inferSelect;
export type Member = typeof members.$inferSelect;
export type Activity = typeof activities.$inferSelect;
export type ActivityService = typeof activityServices.$inferSelect;
export type Category = typeof categories.$inferSelect;
