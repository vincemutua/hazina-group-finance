// Money out (requirements §4).
//
// Paid direct: the recipient is the provider, and the payment is one breakdown row (its item).
// Through a person: a lump sum to someone (the chairperson) who pays the providers; the
// breakdown can be filled in later, and whatever it doesn't cover yet is "not yet accounted for".
// Providers are remembered with their usual item, to fill the next one in faster.

import { asc, eq } from "drizzle-orm";
import type { Db } from "@/db/client";
import { outBreakdown, paymentsOut, providers } from "@/db/schema";
import { normalizeName } from "@/lib/names";
import { tidyItem } from "@/lib/money/split";
import type { MoneyOutValues } from "@/lib/validation/schemas";
import { requireNotFuture, ServiceError } from "./errors";
import { requireOpenEvent } from "./events";
import { requireNewRef } from "./money-in";
import { tidyName } from "./people";

export type MoneyOut = Omit<MoneyOutValues, "paidAt" | "eventId"> & { paidAt: Date; eventId?: number | null };
type Row = { item: string; provider?: string | null; amount: number };

async function remember(tx: Db, rows: Row[]) {
  for (const r of rows) {
    if (!r.provider) continue;
    const name = tidyName(r.provider);
    await tx
      .insert(providers)
      .values({ name, nameKey: normalizeName(name), usualItem: r.item })
      .onConflictDoUpdate({ target: providers.nameKey, set: { usualItem: r.item, updatedAt: new Date() } });
  }
}

function tidyRows(rows: Row[]) {
  return rows.map((r, position) => ({ item: tidyItem(r.item), provider: r.provider ? tidyName(r.provider) : null, amount: r.amount, position }));
}

export async function recordMoneyOut(db: Db, input: MoneyOut, now = new Date()) {
  requireNotFuture(input.paidAt, now);
  return db.transaction(async (raw) => {
    const tx = raw as Db;
    const ref = input.method === "mpesa" ? input.mpesaRef : null;
    if (ref) await requireNewRef(tx, ref);
    if (input.eventId) await requireOpenEvent(tx, input.eventId);
    if (input.method === "cash" && input.fee) throw new ServiceError("Cash has no M-PESA charge.", "fee");

    const recipient = tidyName(input.recipientName);
    const rows = tidyRows(input.throughPerson ? input.breakdown : [{ item: input.item, provider: recipient, amount: input.amount }]);
    if (rows.reduce((s, r) => s + r.amount, 0) > input.amount) throw new ServiceError("The breakdown adds up to more than was sent.", "breakdown");

    const [p] = await tx
      .insert(paymentsOut)
      .values({
        method: input.method,
        mpesaRef: ref,
        recipientName: recipient,
        phoneMasked: input.phoneMasked || null,
        amount: input.amount,
        fee: input.method === "mpesa" ? input.fee : 0,
        paidAt: input.paidAt,
        throughPerson: input.throughPerson,
        eventId: input.eventId ?? null,
        note: input.note || null,
      })
      .returning();
    if (rows.length) await tx.insert(outBreakdown).values(rows.map((r) => ({ ...r, paymentOutId: p!.id })));
    await remember(tx, rows);
    return { id: p!.id };
  });
}

/** Replace the breakdown of money sent through a person (filled in after the event). */
export async function setBreakdown(db: Db, paymentOutId: number, rows: Row[]) {
  return db.transaction(async (raw) => {
    const tx = raw as Db;
    const [p] = await tx.select().from(paymentsOut).where(eq(paymentsOut.id, paymentOutId));
    if (!p) throw new ServiceError("That entry no longer exists.");
    if (p.eventId) await requireOpenEvent(tx, p.eventId);
    const tidy = tidyRows(rows);
    const sum = tidy.reduce((s, r) => s + r.amount, 0);
    if (sum > p.amount) throw new ServiceError("The breakdown adds up to more than was sent.", "rows");
    await tx.delete(outBreakdown).where(eq(outBreakdown.paymentOutId, paymentOutId));
    if (tidy.length) await tx.insert(outBreakdown).values(tidy.map((r) => ({ ...r, paymentOutId })));
    await remember(tx, tidy);
    return { unaccounted: p.amount - sum };
  });
}

export async function deleteMoneyOut(db: Db, id: number) {
  const [p] = await db.select().from(paymentsOut).where(eq(paymentsOut.id, id));
  if (!p) throw new ServiceError("That entry no longer exists.");
  if (p.eventId) await requireOpenEvent(db, p.eventId);
  await db.delete(paymentsOut).where(eq(paymentsOut.id, id));
}

export async function allProviders(db: Db) {
  return db.select().from(providers).orderBy(asc(providers.name));
}
