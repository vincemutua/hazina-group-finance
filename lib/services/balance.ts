// The balance check (requirements §8): the treasurer types the real M-PESA balance; Hazina
// compares it with its own kitty figure for the end of that month (or now, for this month).

import { desc, eq } from "drizzle-orm";
import type { Db } from "@/db/client";
import { balanceChecks } from "@/db/schema";
import { eatMonth, formatKsh, monthRange } from "@/lib/format";
import { balancesAt } from "@/lib/repositories/totals";
import { ServiceError } from "./errors";

export async function recordBalanceCheck(db: Db, input: { month: string; actualBalance: number; note?: string | null }, now = new Date()) {
  if (input.month > eatMonth(now)) throw new ServiceError("That month hasn't started yet.", "month");
  const current = input.month === eatMonth(now);
  const { kitty } = await balancesAt(db, current ? now : monthRange(input.month).to);
  const [row] = await db
    .insert(balanceChecks)
    .values({
      month: input.month,
      checkedAt: now,
      actualBalance: input.actualBalance,
      hazinaBalance: kitty,
      difference: input.actualBalance - kitty,
      note: input.note || null,
    })
    .returning();
  return row!;
}

/** The latest check for a month, or null. */
export async function latestCheck(db: Db, month: string) {
  const [row] = await db.select().from(balanceChecks).where(eq(balanceChecks.month, month)).orderBy(desc(balanceChecks.checkedAt)).limit(1);
  return row ?? null;
}

/** "Balanced ✓", or which way and by how much the books are off. */
export function describeCheck(difference: number) {
  if (difference === 0) return "Balanced ✓";
  const amount = formatKsh(Math.abs(difference));
  return difference > 0
    ? `M-PESA has ${amount} more than Hazina: a payment in may be missing.`
    : `M-PESA has ${amount} less than Hazina: a payment out or a charge may be missing.`;
}
