// The kitty, the group's reserve fund (requirements §4.6). Calculated, never stored:
//
//   Wallet + cash on hand = Kitty + Held for open activities + Not yet sorted
//
// Held for an open activity = what was collected for it minus what was already spent on it
// (never below zero: spending before collecting is an advance from the kitty). Payments still
// waiting in To sort aren't anyone's yet, so they're shown apart rather than counted as kitty.

import type { Db } from "@/db/client";
import * as acts from "@/lib/repositories/activities";
import { accountBalances, kittyAllocations, unsortedInTotal } from "@/lib/repositories/transactions";

export async function getKitty(db: Db) {
  const [balances, open, notSorted] = await Promise.all([accountBalances(db), acts.openActivities(db), unsortedInTotal(db)]);
  const totals = await acts.activityTotals(db, open.map((a) => a.id));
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

export type KittyEntry = {
  at: string; // ISO
  direction: "in" | "out";
  label: string;
  detail: string;
  amount: number;
};

/** What came into the kitty and what went out, newest first. */
export async function kittyHistory(db: Db): Promise<KittyEntry[]> {
  const [closed, rows] = await Promise.all([
    acts.closedActivities(db),
    kittyAllocations(db),
  ]);
  const entries: KittyEntry[] = [
    ...closed
      .filter((a) => a.resultToKitty)
      .map((a) => ({
        at: a.closedAt!.toISOString(),
        direction: a.resultToKitty! > 0 ? ("in" as const) : ("out" as const),
        label: a.resultToKitty! > 0 ? `${a.name} surplus` : `${a.name} shortfall`,
        detail: "Activity closed",
        amount: Math.abs(a.resultToKitty!),
      })),
    ...rows.map((r) => ({
      at: new Date(r.occurredAt).toISOString(),
      direction: r.direction,
      label: r.category,
      detail: r.counterparty ?? "",
      amount: r.amount,
    })),
  ];
  return entries.sort((a, b) => b.at.localeCompare(a.at));
}
