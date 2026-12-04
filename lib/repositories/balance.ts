// Balance checks (requirements §10.1c). Drizzle queries only: no business rules here.

import { and, desc, eq, gte, lt } from "drizzle-orm";
import type { Db } from "@/db/client";
import { accounts, balanceChecks } from "@/db/schema";

type CheckInsert = typeof balanceChecks.$inferInsert;

export async function insertCheck(db: Db, values: CheckInsert) {
  const [row] = await db.insert(balanceChecks).values(values).returning();
  return row!;
}

export async function checkById(db: Db, id: number) {
  const [row] = await db.select().from(balanceChecks).where(eq(balanceChecks.id, id));
  return row ?? null;
}

export async function updateCheck(db: Db, id: number, values: Partial<CheckInsert>) {
  await db.update(balanceChecks).set(values).where(eq(balanceChecks.id, id));
}

/** Checks with their account's slug, newest first; optionally only those read in [from, to). */
export async function listChecks(db: Db, range?: { from: Date; to: Date }, limit = 50) {
  return db
    .select({
      id: balanceChecks.id,
      account: accounts.slug,
      checkedAt: balanceChecks.checkedAt,
      actualBalance: balanceChecks.actualBalance,
      calculatedBalance: balanceChecks.calculatedBalance,
      difference: balanceChecks.difference,
      note: balanceChecks.note,
      resolved: balanceChecks.resolved,
    })
    .from(balanceChecks)
    .innerJoin(accounts, eq(accounts.id, balanceChecks.accountId))
    .where(range ? and(gte(balanceChecks.checkedAt, range.from), lt(balanceChecks.checkedAt, range.to)) : undefined)
    .orderBy(desc(balanceChecks.checkedAt), desc(balanceChecks.id))
    .limit(limit);
}
