// Manual entries: cash, M-PESA payments the system missed, and expenses.
// Database logic only (testable); lib/entries/actions.ts adds the signed-in check.
//
//  Money in  -> saved as an *unsorted* payment, then sorted in the To sort inbox like any
//               other payment (same payer and member suggestions).
//  Money out -> saved as a sorted expense with its category, plus the M-PESA charge as a
//               separate "M-PESA fees" expense so costs are tracked (requirements §4).

import { and, eq, inArray } from "drizzle-orm";
import { randomBytes } from "node:crypto";
import { z } from "zod";
import type { Db } from "@/db/client";
import { accounts, activities, allocations, categories, payments } from "@/db/schema";
import { maskPhone } from "@/lib/names";

export const EXPENSE_CATEGORIES = ["activity-costs", "snack-stock", "transport", "fees", "other-expense"] as const;

export const entryInput = z
  .object({
    direction: z.enum(["in", "out"]),
    account: z.enum(["general", "till", "cash"]),
    amount: z.number().int().positive().max(100_000_000), // up to Ksh 1,000,000
    /** "YYYY-MM-DDTHH:mm" in East Africa Time. */
    occurredAt: z.string().regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/),
    receipt: z.string().trim().toUpperCase().nullable(),
    party: z.string().trim().min(2).max(120),
    phone: z.string().trim().max(20).nullable(),
    category: z.enum(EXPENSE_CATEGORIES).nullable(),
    activityId: z.number().int().positive().nullable(),
    fee: z.number().int().min(0).max(1_000_000).nullable(),
    note: z.string().trim().max(300).nullable(),
  })
  .superRefine((v, ctx) => {
    const issue = (message: string, path: string) => ctx.addIssue({ code: "custom", message, path: [path] });
    if (v.direction === "out" && v.account === "till") issue("Spending only comes from the General line or cash.", "account");
    if (v.account !== "cash" && !/^[A-Z0-9]{10}$/.test(v.receipt ?? "")) issue("Enter the 10-character M-PESA receipt code.", "receipt");
    if (v.direction === "out" && !v.category) issue("Pick what the money was spent on.", "category");
    if (v.direction === "in" && v.category) issue("Money in is sorted in the To sort inbox.", "category");
    if (v.activityId && v.category !== "activity-costs") issue("Only activity costs belong to an activity.", "activityId");
    if (v.fee && (v.direction !== "out" || v.account === "cash")) issue("Only M-PESA payments out have a charge.", "fee");
  });

export type EntryInput = z.input<typeof entryInput>;
export type EntryResult =
  | { ok: true; paymentId: number; direction: "in" | "out" }
  | { ok: false; error: string; field?: string };

class Refusal extends Error {
  constructor(message: string, readonly field?: string) {
    super(message);
  }
}

/** "2026-12-02T09:14" (EAT) -> Date. */
export function fromEatLocal(local: string): Date {
  return new Date(`${local}:00+03:00`);
}

const cashReceipt = (local: string) => `CASH-${local.slice(0, 10).replace(/-/g, "")}-${randomBytes(3).toString("hex").toUpperCase()}`;

export async function createEntry(db: Db, raw: EntryInput, now = new Date()): Promise<EntryResult> {
  const parsed = entryInput.safeParse(raw);
  if (!parsed.success) {
    const first = parsed.error.issues[0];
    return { ok: false, error: first?.code === "custom" ? first.message : "Something in the form isn't valid.", field: String(first?.path[0] ?? "") };
  }
  const v = parsed.data;
  const occurredAt = fromEatLocal(v.occurredAt);
  if (Number.isNaN(occurredAt.getTime())) return { ok: false, error: "That date isn't valid.", field: "occurredAt" };
  if (occurredAt.getTime() > now.getTime() + 10 * 60_000) return { ok: false, error: "The date is in the future.", field: "occurredAt" };

  try {
    const id = await db.transaction(async (tx) => {
      const [account] = await tx.select({ id: accounts.id }).from(accounts).where(eq(accounts.slug, v.account));
      if (!account) throw new Refusal("That account doesn't exist.", "account");

      const receipt = v.account === "cash" ? cashReceipt(v.occurredAt) : v.receipt!;
      if (v.account !== "cash") {
        const [dupe] = await tx
          .select({ amount: payments.amount, occurredAt: payments.occurredAt })
          .from(payments)
          .where(inArray(payments.mpesaReceipt, [receipt, `${receipt}-FEE`]));
        if (dupe) {
          const when = dupe.occurredAt.toLocaleDateString("en-GB", { timeZone: "Africa/Nairobi", day: "numeric", month: "short" });
          throw new Refusal(`Receipt ${receipt} is already recorded (Ksh ${(dupe.amount / 100).toLocaleString("en-KE")} on ${when}).`, "receipt");
        }
      }

      const [payment] = await tx
        .insert(payments)
        .values({
          accountId: account.id,
          mpesaReceipt: receipt,
          occurredAt,
          direction: v.direction,
          amount: v.amount,
          senderName: v.party,
          senderPhoneMasked: v.phone ? maskPhone(v.phone) || null : null,
          note: v.note || null,
          source: "manual",
          status: v.direction === "in" ? "unsorted" : "sorted",
          sortedAt: v.direction === "in" ? null : now,
        })
        .returning({ id: payments.id });

      if (v.direction === "out") {
        const slugs = v.fee ? [v.category!, "fees"] : [v.category!];
        const cats = await tx.select({ id: categories.id, slug: categories.slug }).from(categories).where(inArray(categories.slug, slugs));
        const cat = (slug: string) => cats.find((c) => c.slug === slug)?.id;
        if (!cat(v.category!)) throw new Refusal("That category doesn't exist.", "category");
        if (v.activityId) {
          const [a] = await tx.select({ id: activities.id }).from(activities).where(eq(activities.id, v.activityId));
          if (!a) throw new Refusal("That activity doesn't exist.", "activityId");
        }
        await tx.insert(allocations).values({ paymentId: payment.id, categoryId: cat(v.category!)!, activityId: v.activityId, amount: v.amount });

        if (v.fee) {
          const [fee] = await tx
            .insert(payments)
            .values({
              accountId: account.id,
              mpesaReceipt: `${receipt}-FEE`,
              occurredAt,
              direction: "out",
              amount: v.fee,
              senderName: "Safaricom",
              note: `M-PESA charge for ${receipt}`,
              source: "manual",
              status: "sorted",
              sortedAt: now,
            })
            .returning({ id: payments.id });
          await tx.insert(allocations).values({ paymentId: fee.id, categoryId: cat("fees")!, amount: v.fee });
        }
      }
      return payment.id;
    });
    return { ok: true, paymentId: id, direction: v.direction };
  } catch (e) {
    if (e instanceof Refusal) return { ok: false, error: e.message, field: e.field };
    console.error("createEntry failed", e);
    return { ok: false, error: "Couldn't save. Check your connection and try again." };
  }
}

/** For the form: what the treasurer can pick. */
export async function loadEntryOptions(db: Db) {
  const [cats, acts] = await Promise.all([
    db
      .select({ slug: categories.slug, name: categories.name })
      .from(categories)
      .where(and(eq(categories.kind, "expense"), inArray(categories.slug, [...EXPENSE_CATEGORIES])))
      .orderBy(categories.sortOrder),
    db
      .select({ id: activities.id, name: activities.name, status: activities.status })
      .from(activities)
      .orderBy(activities.endDate),
  ]);
  return { categories: cats, activities: acts.reverse() };
}
