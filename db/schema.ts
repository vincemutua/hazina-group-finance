// Hazina's database (requirements v4 §13). Money is whole cents (Ksh × 100), never decimals.
// The kitty is never stored: it is calculated from money in and money out (lib/services/kitty.ts).

import { sql } from "drizzle-orm";
import { boolean, date, index, integer, jsonb, pgEnum, pgTable, serial, text, timestamp, uniqueIndex } from "drizzle-orm/pg-core";

export const personRole = pgEnum("person_role", ["member", "patron", "matron"]);
export const eventType = pgEnum("event_type", ["registration", "event", "collection"]);
/** Upcoming / current / past come from the date and closing; only these are chosen by hand. */
export const eventState = pgEnum("event_state", ["active", "postponed", "cancelled"]);
export const payMethod = pgEnum("pay_method", ["mpesa", "cash"]);
export const paymentPurpose = pgEnum("payment_purpose", ["registration", "event", "collection", "donation", "church"]);

/** Members, patrons and matrons (§7). */
export const people = pgTable(
  "people",
  {
    id: serial("id").primaryKey(),
    fullName: text("full_name").notNull(),
    /** "MARY W NJERI": how an M-PESA name is matched to a person. */
    nameKey: text("name_key").notNull(),
    role: personRole("role").notNull().default("member"),
    memberSince: date("member_since"),
    phoneMasked: text("phone_masked"),
    active: boolean("active").notNull().default(true),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("people_name_key_idx").on(t.nameKey)],
);

/** Registration, events and collections (§5, §6). */
export const events = pgTable(
  "events",
  {
    id: serial("id").primaryKey(),
    type: eventType("type").notNull(),
    name: text("name").notNull(),
    venue: text("venue"),
    eventDate: date("event_date").notNull(),
    /** The first date, kept when an event is postponed. */
    originalDate: date("original_date"),
    /** Per person. For collections it is a guide: members can give more. */
    amountPerPerson: integer("amount_per_person").notNull(),
    state: eventState("state").notNull().default("active"),
    closedAt: timestamp("closed_at", { withTimezone: true }),
    /** Kitty before and after, fixed when the event is closed (§6.6). */
    kittyBefore: integer("kitty_before"),
    kittyAfter: integer("kitty_after"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("events_date_idx").on(t.eventDate)],
);

/**
 * The planned budget for an event (e.g. what the church shares): item and amount. The event page
 * shows it against what was actually spent, item by item.
 */
export const eventBudget = pgTable(
  "event_budget",
  {
    id: serial("id").primaryKey(),
    eventId: integer("event_id")
      .notNull()
      .references(() => events.id, { onDelete: "cascade" }),
    item: text("item").notNull(),
    amount: integer("amount").notNull(),
    position: integer("position").notNull().default(0),
  },
  (t) => [index("event_budget_event_idx").on(t.eventId)],
);

/** Cash taken to the line: a transfer, never new income (§3). */
export const cashDeposits = pgTable(
  "cash_deposits",
  {
    id: serial("id").primaryKey(),
    amount: integer("amount").notNull(),
    depositedAt: timestamp("deposited_at", { withTimezone: true }).notNull(),
    mpesaRef: text("mpesa_ref"),
    note: text("note"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("cash_deposits_ref_idx").on(t.mpesaRef).where(sql`${t.mpesaRef} IS NOT NULL`)],
);

/** Money in (§3). */
export const paymentsIn = pgTable(
  "payments_in",
  {
    id: serial("id").primaryKey(),
    method: payMethod("method").notNull(),
    /** The M-PESA reference: required for M-PESA, null for cash. Stops double recording. */
    mpesaRef: text("mpesa_ref"),
    payerName: text("payer_name").notNull(),
    phoneMasked: text("phone_masked"),
    amount: integer("amount").notNull(),
    paidAt: timestamp("paid_at", { withTimezone: true }).notNull(),
    thirdParty: boolean("third_party").notNull().default(false),
    purpose: paymentPurpose("purpose").notNull(),
    eventId: integer("event_id").references(() => events.id),
    /** Cash only: the deposit that took it to the line. */
    depositId: integer("deposit_id").references(() => cashDeposits.id),
    note: text("note"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("payments_in_ref_idx").on(t.mpesaRef).where(sql`${t.mpesaRef} IS NOT NULL`),
    index("payments_in_paid_at_idx").on(t.paidAt),
    index("payments_in_event_idx").on(t.eventId),
  ],
);

/** How a payment is shared across members (one row per member covered). */
export const paymentMembers = pgTable(
  "payment_members",
  {
    id: serial("id").primaryKey(),
    paymentId: integer("payment_id")
      .notNull()
      .references(() => paymentsIn.id, { onDelete: "cascade" }),
    personId: integer("person_id")
      .notNull()
      .references(() => people.id),
    amount: integer("amount").notNull(),
  },
  (t) => [uniqueIndex("payment_members_unique_idx").on(t.paymentId, t.personId), index("payment_members_person_idx").on(t.personId)],
);

/** Money out (§4). */
export const paymentsOut = pgTable(
  "payments_out",
  {
    id: serial("id").primaryKey(),
    method: payMethod("method").notNull(),
    mpesaRef: text("mpesa_ref"),
    recipientName: text("recipient_name").notNull(),
    phoneMasked: text("phone_masked"),
    amount: integer("amount").notNull(),
    /** M-PESA transaction cost, from the SMS. Without it the kitty would never match M-PESA. */
    fee: integer("fee").notNull().default(0),
    paidAt: timestamp("paid_at", { withTimezone: true }).notNull(),
    /** A lump sum sent to someone (e.g. the chairperson) who pays the providers. */
    throughPerson: boolean("through_person").notNull().default(false),
    eventId: integer("event_id").references(() => events.id),
    note: text("note"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("payments_out_ref_idx").on(t.mpesaRef).where(sql`${t.mpesaRef} IS NOT NULL`),
    index("payments_out_paid_at_idx").on(t.paidAt),
    index("payments_out_event_idx").on(t.eventId),
  ],
);

/** What money out actually paid for: one row when paid direct, several when sent through a person. */
export const outBreakdown = pgTable(
  "out_breakdown",
  {
    id: serial("id").primaryKey(),
    paymentOutId: integer("payment_out_id")
      .notNull()
      .references(() => paymentsOut.id, { onDelete: "cascade" }),
    item: text("item").notNull(),
    provider: text("provider"),
    amount: integer("amount").notNull(),
    position: integer("position").notNull().default(0),
  },
  (t) => [index("out_breakdown_payment_idx").on(t.paymentOutId)],
);

/** Service providers, remembered with their usual item ("Super Metro → Transport"). */
export const providers = pgTable("providers", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  nameKey: text("name_key").notNull().unique(),
  usualItem: text("usual_item").notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

/** The real M-PESA balance, typed in by the treasurer, against Hazina's figure (§8). */
export const balanceChecks = pgTable(
  "balance_checks",
  {
    id: serial("id").primaryKey(),
    month: text("month").notNull(), // YYYY-MM
    checkedAt: timestamp("checked_at", { withTimezone: true }).notNull(),
    actualBalance: integer("actual_balance").notNull(),
    hazinaBalance: integer("hazina_balance").notNull(),
    difference: integer("difference").notNull(),
    note: text("note"),
  },
  (t) => [index("balance_checks_month_idx").on(t.month)],
);

/** Monthly sheets saved on the last day of each month (§8). */
export const monthlyReports = pgTable("monthly_reports", {
  month: text("month").primaryKey(), // YYYY-MM
  generatedAt: timestamp("generated_at", { withTimezone: true }).notNull(),
  data: jsonb("data").notNull(),
});

/** Small settings: the starting balance, the demo flag. */
export const appMeta = pgTable("app_meta", {
  key: text("key").primaryKey(),
  value: text("value").notNull(),
});

export type Person = typeof people.$inferSelect;
export type Event = typeof events.$inferSelect;
export type PaymentIn = typeof paymentsIn.$inferSelect;
export type PaymentOut = typeof paymentsOut.$inferSelect;
