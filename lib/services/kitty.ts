// The kitty, the group's reserve fund (requirements §4.6). Calculated, never stored:
//
//   Wallet + cash on hand = Kitty + Held for open activities + Not yet sorted
//
// Held for an open activity = what was collected for it minus what was already spent on it
// (never below zero: spending before collecting is an advance from the kitty). Payments still
// waiting in To sort aren't anyone's yet, so they're shown apart rather than counted as kitty.

import type { Db } from "@/db/client";
import * as acts from "@/lib/repositories/activities";
import { accountBalances, kittyAllocations, openingBalances, unsortedInTotal, unsortedOutTotal } from "@/lib/repositories/transactions";

/**
 * The kitty now, or as it stood at a moment (`at`) going by today's records: what was in the
 * accounts then, minus what was held for the activities open then, minus payments received
 * by then that are still not sorted.
 */
export async function getKitty(db: Db, at?: Date) {
  const [balances, open, notSorted] = await Promise.all([
    accountBalances(db, at),
    at ? acts.activitiesOpenAt(db, at) : acts.openActivities(db),
    unsortedInTotal(db, at),
  ]);
  const totals = await acts.activityTotals(db, open.map((a) => a.id), at);
  const wallet = balances.find((b) => b.slug === "wallet")?.balance ?? 0;
  const cashOnHand = balances.find((b) => b.slug === "cash")?.balance ?? 0;
  const heldFor = open.map((a) => {
    const t = totals.get(a.id) ?? { collected: 0, spent: 0 };
    return { activityId: a.id, name: a.name, collected: t.collected, spent: t.spent, held: Math.max(0, t.collected - t.spent) };
  });
  const held = heldFor.reduce((s, h) => s + h.held, 0);
  const total = wallet + cashOnHand;
  return { wallet, cashOnHand, total, held, notSorted, kitty: total - held - notSorted, heldFor };
}

export type KittyEntryKind = "opening" | "income" | "spending" | "fee" | "surplus" | "shortfall" | "advance" | "unsorted-out";

export type KittyEntry = {
  /** Stable key for lists. */
  key: string;
  kind: KittyEntryKind;
  /** ISO time; null for what applies right now (advances, unsorted spending). */
  at: string | null;
  direction: "in" | "out";
  label: string;
  detail: string;
  /** Kitty category name (Donation, Welfare and gifts…), for income and spending. */
  category?: string;
  amount: number;
  activityId?: number;
  /** The kitty after this entry. */
  balance: number;
};

/**
 * What came into the kitty and what went out, newest first, with the kitty after each entry.
 *
 * It accounts for every shilling of the kitty, so the newest balance equals getKitty().kitty:
 *  - the opening balance (what the accounts held when Hazina started),
 *  - income and spending with no activity (allocations in a kitty category, incl. M-PESA fees),
 *  - each closed activity's surplus (in) or shortfall (out), dated when it closed,
 *  - right now: open activities that spent more than they collected (an advance from the kitty,
 *    settled when the activity closes) and money out not yet sorted.
 * `difference` is what's left unexplained: always 0 unless a record breaks a rule.
 */
export async function kittyHistory(db: Db) {
  const [closed, rows, open, openings, unsortedOut, kitty] = await Promise.all([
    acts.closedActivities(db),
    kittyAllocations(db),
    acts.openActivities(db),
    openingBalances(db),
    unsortedOutTotal(db),
    getKitty(db),
  ]);
  const openTotals = await acts.activityTotals(db, open.map((a) => a.id));

  type Draft = Omit<KittyEntry, "balance">;
  const dated: Draft[] = [];
  const opening = openings.reduce((s, o) => s + o.amount, 0);
  if (opening !== 0) {
    const on = openings.map((o) => o.on).filter(Boolean).sort()[0];
    const at = on ? new Date(`${on}T00:00:00+03:00`) : openings.map((o) => o.createdAt).sort((a, b) => +a - +b)[0]!;
    dated.push({ key: "opening", kind: "opening", at: at.toISOString(), direction: opening > 0 ? "in" : "out", label: "Opening balance", detail: "When Hazina started keeping the books", amount: Math.abs(opening) });
  }
  for (const a of closed) {
    if (!a.resultToKitty) continue;
    const surplus = a.resultToKitty > 0;
    dated.push({
      key: `activity-${a.id}`,
      kind: surplus ? "surplus" : "shortfall",
      at: a.closedAt!.toISOString(),
      direction: surplus ? "in" : "out",
      label: `${a.name} ${surplus ? "surplus" : "shortfall"}`,
      detail: "Activity closed",
      amount: Math.abs(a.resultToKitty),
      activityId: a.id,
    });
  }
  for (const [i, r] of rows.entries()) {
    const fee = r.type === "fee";
    dated.push({
      key: `tx-${r.transactionId}-${i}`,
      kind: fee ? "fee" : r.direction === "in" ? "income" : "spending",
      at: new Date(r.occurredAt).toISOString(),
      direction: r.direction,
      label: fee ? "M-PESA charge" : (r.note ?? r.counterparty ?? r.category),
      detail: fee ? (r.paidTo ? `On sending to ${r.paidTo}` : r.category) : [r.category, r.note ? r.counterparty : null].filter(Boolean).join(" · "),
      category: r.category,
      amount: r.amount,
    });
  }
  dated.sort((a, b) => a.at!.localeCompare(b.at!) || a.key.localeCompare(b.key));

  const now: Draft[] = [];
  for (const a of open) {
    const t = openTotals.get(a.id) ?? { collected: 0, spent: 0 };
    if (t.spent > t.collected)
      now.push({
        key: `advance-${a.id}`,
        kind: "advance",
        at: null,
        direction: "out",
        label: `Advanced to ${a.name}`,
        detail: "Spent before enough was collected; settled when it closes",
        amount: t.spent - t.collected,
        activityId: a.id,
      });
  }
  if (unsortedOut > 0)
    now.push({ key: "unsorted-out", kind: "unsorted-out", at: null, direction: "out", label: "Spending not yet sorted", detail: "Sort it to an activity or a kitty category", amount: unsortedOut });

  let balance = 0;
  const entries: KittyEntry[] = [...dated, ...now].map((e) => {
    balance += e.direction === "in" ? e.amount : -e.amount;
    return { ...e, balance };
  });
  return { entries: entries.reverse(), position: kitty, difference: kitty.kitty - balance };
}
