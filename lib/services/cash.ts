// Cash (requirements §3): recorded when the treasurer receives it, shown as cash on hand, then
// deposited to the line. A deposit is a transfer into the kitty, never new income.

import { and, asc, eq, inArray, isNull } from "drizzle-orm";
import type { Db } from "@/db/client";
import { cashDeposits, paymentsIn } from "@/db/schema";
import { requireNotFuture, ServiceError } from "./errors";
import { requireNewRef } from "./money-in";

export async function pendingCash(db: Db) {
  return db
    .select()
    .from(paymentsIn)
    .where(and(eq(paymentsIn.method, "cash"), isNull(paymentsIn.depositId)))
    .orderBy(asc(paymentsIn.paidAt));
}

export async function depositCash(db: Db, input: { paymentIds: number[]; depositedAt: Date; mpesaRef?: string | null }, now = new Date()) {
  requireNotFuture(input.depositedAt, now, "depositedAt");
  return db.transaction(async (raw) => {
    const tx = raw as Db;
    const ids = [...new Set(input.paymentIds)];
    if (!ids.length) throw new ServiceError("Tick the cash you deposited.", "paymentIds");
    const rows = await tx.select().from(paymentsIn).where(inArray(paymentsIn.id, ids));
    if (rows.length !== ids.length || rows.some((r) => r.method !== "cash")) throw new ServiceError("Only cash entries can be deposited.", "paymentIds");
    if (rows.some((r) => r.depositId)) throw new ServiceError("Some of this cash is already deposited.", "paymentIds");
    if (rows.some((r) => r.paidAt > input.depositedAt)) throw new ServiceError("The deposit can't be before the cash was received.", "depositedAt");
    if (input.mpesaRef) await requireNewRef(tx, input.mpesaRef);
    const amount = rows.reduce((s, r) => s + r.amount, 0);
    const [d] = await tx.insert(cashDeposits).values({ amount, depositedAt: input.depositedAt, mpesaRef: input.mpesaRef || null }).returning();
    await tx.update(paymentsIn).set({ depositId: d!.id }).where(inArray(paymentsIn.id, ids));
    return { id: d!.id, amount };
  });
}
