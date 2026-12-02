// Drizzle schema (docs/requirements.md §7).
// Every table has RLS on with no policies, so Supabase's public Data API cannot read
// them. The app connects as the database owner (DATABASE_URL), which bypasses RLS.
// Money is always integer cents (bigint, read as a JS number: safe up to ~Ksh 90 trillion).
// Timestamps are stored in UTC (timestamptz) and shown in East Africa Time.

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

export const accountType = pgEnum("account_type", ["till", "phone", "cash"]);
export const direction = pgEnum("direction", ["in", "out"]);
export const paymentSource = pgEnum("payment_source", ["daraja", "statement", "manual", "seed"]);
export const paymentStatus = pgEnum("payment_status", ["unsorted", "sorted"]);
export const categoryKind = pgEnum("category_kind", ["income", "expense", "transfer"]);
export const activityStatus = pgEnum("activity_status", ["open", "closed"]);

/** The money holders: Sales Till, General line, Cash. */
export const accounts = pgTable("accounts", {
  id: serial("id").primaryKey(),
  slug: text("slug").notNull().unique(), // "till" | "general" | "cash"
  name: text("name").notNull(),
  type: accountType("type").notNull(),
  detail: text("detail"), // e.g. "Buy Goods · Till ••• 482"
  openingBalance: cents("opening_balance").notNull().default(0),
  openingDate: date("opening_date").notNull(),
  createdAt: createdAt(),
}).enableRLS();

export const categories = pgTable("categories", {
  id: serial("id").primaryKey(),
  slug: text("slug").notNull().unique(),
  name: text("name").notNull(),
  kind: categoryKind("kind").notNull(),
  /** Whether allocations in this category are for a member (registration, activity payment). */
  perMember: boolean("per_member").notNull().default(false),
  sortOrder: integer("sort_order").notNull().default(0),
}).enableRLS();

export const members = pgTable(
  "members",
  {
    id: serial("id").primaryKey(),
    fullName: text("full_name").notNull(),
    phone: text("phone"),
    active: boolean("active").notNull().default(true),
    createdAt: createdAt(),
  },
  (t) => [index("members_full_name_idx").on(t.fullName)],
).enableRLS();

/**
 * A person who sends money (often a parent). Identified by their normalised
 * M-PESA name plus the visible part of their phone number, so two different
 * "JOHN KAMAU"s with different phones stay separate.
 */
export const payers = pgTable(
  "payers",
  {
    id: serial("id").primaryKey(),
    displayName: text("display_name").notNull(),
    normalizedName: text("normalized_name").notNull(),
    phoneMasked: text("phone_masked").notNull().default(""),
    nameVariants: text("name_variants").array().notNull().default(sql`'{}'::text[]`),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex("payers_identity_idx").on(t.normalizedName, t.phoneMasked)],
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
    relationship: text("relationship"),
    timesConfirmed: integer("times_confirmed").notNull().default(0),
    lastConfirmedAt: timestamp("last_confirmed_at", { withTimezone: true }),
  },
  (t) => [primaryKey({ columns: [t.payerId, t.memberId] })],
).enableRLS();

export const activities = pgTable(
  "activities",
  {
    id: serial("id").primaryKey(),
    name: text("name").notNull(),
    feePerMember: cents("fee_per_member"),
    startDate: date("start_date").notNull(),
    endDate: date("end_date").notNull(),
    status: activityStatus("status").notNull().default("open"),
    createdAt: createdAt(),
  },
  (t) => [check("activities_fee_positive", sql`${t.feePerMember} IS NULL OR ${t.feePerMember} > 0`)],
).enableRLS();

/** What M-PESA (or the treasurer, for cash) recorded. One row per transaction. */
export const payments = pgTable(
  "payments",
  {
    id: serial("id").primaryKey(),
    accountId: integer("account_id")
      .notNull()
      .references(() => accounts.id),
    /** Unique so re-imports never duplicate. Cash entries get a generated CASH-… code. */
    mpesaReceipt: text("mpesa_receipt").notNull().unique(),
    occurredAt: timestamp("occurred_at", { withTimezone: true }).notNull(),
    direction: direction("direction").notNull(),
    amount: cents("amount").notNull(),
    senderName: text("sender_name"),
    senderPhoneMasked: text("sender_phone_masked"),
    rawDetails: text("raw_details"),
    note: text("note"),
    source: paymentSource("source").notNull(),
    status: paymentStatus("status").notNull().default("unsorted"),
    payerId: integer("payer_id").references(() => payers.id, { onDelete: "set null" }),
    sortedAt: timestamp("sorted_at", { withTimezone: true }),
    createdAt: createdAt(),
  },
  (t) => [
    check("payments_amount_positive", sql`${t.amount} > 0`),
    index("payments_status_idx").on(t.status, t.occurredAt),
    index("payments_account_time_idx").on(t.accountId, t.occurredAt),
  ],
).enableRLS();

/**
 * A piece of a payment assigned to a member and/or activity, under a category.
 * The allocations of a payment must add up to its amount (enforced when sorting).
 */
export const allocations = pgTable(
  "allocations",
  {
    id: serial("id").primaryKey(),
    paymentId: integer("payment_id")
      .notNull()
      .references(() => payments.id, { onDelete: "cascade" }),
    memberId: integer("member_id").references(() => members.id, { onDelete: "set null" }),
    activityId: integer("activity_id").references(() => activities.id, { onDelete: "set null" }),
    categoryId: integer("category_id")
      .notNull()
      .references(() => categories.id),
    amount: cents("amount").notNull(),
    createdAt: createdAt(),
  },
  (t) => [
    check("allocations_amount_positive", sql`${t.amount} > 0`),
    index("allocations_payment_idx").on(t.paymentId),
    index("allocations_member_idx").on(t.memberId),
    index("allocations_activity_idx").on(t.activityId),
  ],
).enableRLS();

/** Money moved between the group's own lines (never income). Fees are tracked as costs. */
export const transfers = pgTable("transfers", {
  id: serial("id").primaryKey(),
  fromPaymentId: integer("from_payment_id")
    .notNull()
    .references(() => payments.id, { onDelete: "cascade" }),
  toPaymentId: integer("to_payment_id")
    .notNull()
    .references(() => payments.id, { onDelete: "cascade" }),
  feePaymentId: integer("fee_payment_id").references(() => payments.id, { onDelete: "set null" }),
  fee: cents("fee").notNull().default(0),
}).enableRLS();

export const statementImports = pgTable("statement_imports", {
  id: serial("id").primaryKey(),
  accountId: integer("account_id")
    .notNull()
    .references(() => accounts.id),
  periodStart: date("period_start").notNull(),
  periodEnd: date("period_end").notNull(),
  fileName: text("file_name").notNull(),
  importedAt: timestamp("imported_at", { withTimezone: true }).notNull().defaultNow(),
}).enableRLS();

// ---- Relations (for the relational query API) ----

export const accountsRelations = relations(accounts, ({ many }) => ({ payments: many(payments) }));

export const paymentsRelations = relations(payments, ({ one, many }) => ({
  account: one(accounts, { fields: [payments.accountId], references: [accounts.id] }),
  payer: one(payers, { fields: [payments.payerId], references: [payers.id] }),
  allocations: many(allocations),
}));

export const allocationsRelations = relations(allocations, ({ one }) => ({
  payment: one(payments, { fields: [allocations.paymentId], references: [payments.id] }),
  member: one(members, { fields: [allocations.memberId], references: [members.id] }),
  activity: one(activities, { fields: [allocations.activityId], references: [activities.id] }),
  category: one(categories, { fields: [allocations.categoryId], references: [categories.id] }),
}));

export const membersRelations = relations(members, ({ many }) => ({
  allocations: many(allocations),
  payerLinks: many(payerMembers),
}));

export const payersRelations = relations(payers, ({ many }) => ({
  payments: many(payments),
  memberLinks: many(payerMembers),
}));

export const payerMembersRelations = relations(payerMembers, ({ one }) => ({
  payer: one(payers, { fields: [payerMembers.payerId], references: [payers.id] }),
  member: one(members, { fields: [payerMembers.memberId], references: [members.id] }),
}));

export const activitiesRelations = relations(activities, ({ many }) => ({ allocations: many(allocations) }));
export const categoriesRelations = relations(categories, ({ many }) => ({ allocations: many(allocations) }));

export type Payment = typeof payments.$inferSelect;
export type Member = typeof members.$inferSelect;
export type Activity = typeof activities.$inferSelect;
export type Category = typeof categories.$inferSelect;
