// The sums everything else is built on. Postgres returns sums as strings; money is integer cents.

import { and, eq, gte, inArray, lt, sql } from "drizzle-orm";
import type { Db } from "@/db/client";
import { appMeta, cashDeposits, outBreakdown, paymentsIn, paymentsOut } from "@/db/schema";

const n = (v: unknown) => (v == null ? 0 : Number(v));

/** Only rows inside [from, to) when given. */
function window(col: typeof paymentsIn.paidAt | typeof paymentsOut.paidAt | typeof cashDeposits.depositedAt, from?: Date, to?: Date) {
  return and(from ? gte(col, from) : undefined, to ? lt(col, to) : undefined);
}

export async function openingBalance(db: Db) {
  const [row] = await db.select({ value: appMeta.value }).from(appMeta).where(eq(appMeta.key, "opening_balance"));
  return row ? Number(row.value) || 0 : 0;
}

/** Money moved, by account, between `from` and `to` (both optional). */
export async function flows(db: Db, from?: Date, to?: Date) {
  const [inRows, outRows, dep] = await Promise.all([
    db
      .select({ method: paymentsIn.method, total: sql<string>`coalesce(sum(${paymentsIn.amount}), 0)` })
      .from(paymentsIn)
      .where(window(paymentsIn.paidAt, from, to))
      .groupBy(paymentsIn.method),
    db
      .select({
        method: paymentsOut.method,
        amount: sql<string>`coalesce(sum(${paymentsOut.amount}), 0)`,
        fees: sql<string>`coalesce(sum(${paymentsOut.fee}), 0)`,
      })
      .from(paymentsOut)
      .where(window(paymentsOut.paidAt, from, to))
      .groupBy(paymentsOut.method),
    db
      .select({ total: sql<string>`coalesce(sum(${cashDeposits.amount}), 0)` })
      .from(cashDeposits)
      .where(window(cashDeposits.depositedAt, from, to)),
  ]);
  const inBy = (m: string) => n(inRows.find((r) => r.method === m)?.total);
  const outBy = (m: string) => outRows.find((r) => r.method === m);
  return {
    inMpesa: inBy("mpesa"),
    inCash: inBy("cash"),
    outMpesa: n(outBy("mpesa")?.amount),
    feesMpesa: n(outBy("mpesa")?.fees),
    outCash: n(outBy("cash")?.amount) + n(outBy("cash")?.fees),
    deposits: n(dep[0]?.total),
  };
}

/**
 * The kitty is the money on the M-PESA line (§2), calculated, never typed:
 *   kitty = starting balance + M-PESA in + cash deposited − M-PESA out − M-PESA charges
 * Cash the treasurer is holding is shown separately until it is deposited (§9.2).
 */
export async function balancesAt(db: Db, at?: Date) {
  const [opening, f] = await Promise.all([openingBalance(db), flows(db, undefined, at)]);
  const kitty = opening + f.inMpesa + f.deposits - f.outMpesa - f.feesMpesa;
  const cashOnHand = f.inCash - f.deposits - f.outCash;
  return { kitty, cashOnHand, total: kitty + cashOnHand };
}

export type EventTotals = {
  collected: number;
  fromMembers: number;
  fromChurch: number;
  fromPatrons: number;
  spent: number;
  fees: number;
  payments: number;
  /** People who paid (members, and patrons/matrons for collections). */
  paidCount: number;
};

const EMPTY: EventTotals = { collected: 0, fromMembers: 0, fromChurch: 0, fromPatrons: 0, spent: 0, fees: 0, payments: 0, paidCount: 0 };

/** Collected, spent and who paid, for each event asked for (or every event). */
export async function eventTotals(db: Db, ids?: number[], before?: Date): Promise<Map<number, EventTotals>> {
  const list = ids && (ids.length ? ids : [-1]);
  const [ins, outs, people] = await Promise.all([
    db
      .select({
        eventId: paymentsIn.eventId,
        total: sql<string>`coalesce(sum(${paymentsIn.amount}), 0)`,
        church: sql<string>`coalesce(sum(${paymentsIn.amount}) filter (where ${paymentsIn.purpose} = 'church'), 0)`,
        payments: sql<string>`count(*)`,
      })
      .from(paymentsIn)
      .where(and(list ? inArray(paymentsIn.eventId, list) : sql`${paymentsIn.eventId} IS NOT NULL`, before ? lt(paymentsIn.paidAt, before) : undefined))
      .groupBy(paymentsIn.eventId),
    db
      .select({
        eventId: paymentsOut.eventId,
        amount: sql<string>`coalesce(sum(${paymentsOut.amount}), 0)`,
        fees: sql<string>`coalesce(sum(${paymentsOut.fee}), 0)`,
      })
      .from(paymentsOut)
      .where(and(list ? inArray(paymentsOut.eventId, list) : sql`${paymentsOut.eventId} IS NOT NULL`, before ? lt(paymentsOut.paidAt, before) : undefined))
      .groupBy(paymentsOut.eventId),
    db.execute(sql`
      SELECT p.event_id AS "eventId",
             COUNT(DISTINCT pm.person_id) AS "paidCount",
             COALESCE(SUM(pm.amount) FILTER (WHERE pe.role <> 'member'), 0) AS "patrons"
      FROM payment_members pm
      JOIN payments_in p ON p.id = pm.payment_id
      JOIN people pe ON pe.id = pm.person_id
      WHERE p.event_id IS NOT NULL AND p.purpose IN ('registration', 'event', 'collection')
        ${list ? sql`AND p.event_id IN (${sql.join(list.map((i) => sql`${i}`), sql`, `)})` : sql``}
        ${before ? sql`AND p.paid_at < ${before.toISOString()}` : sql``}
      GROUP BY p.event_id`),
  ]);
  const peopleRows = (Array.isArray(people) ? people : ((people as { rows?: unknown[] }).rows ?? [])) as { eventId: number; paidCount: string; patrons: string }[];

  const map = new Map<number, EventTotals>();
  const get = (id: number) => {
    if (!map.has(id)) map.set(id, { ...EMPTY });
    return map.get(id)!;
  };
  for (const r of ins) {
    const t = get(r.eventId!);
    t.collected = n(r.total);
    t.fromChurch = n(r.church);
    t.payments = n(r.payments);
  }
  for (const r of outs) {
    const t = get(r.eventId!);
    t.spent = n(r.amount) + n(r.fees);
    t.fees = n(r.fees);
  }
  for (const r of peopleRows) {
    const t = get(Number(r.eventId));
    t.paidCount = n(r.paidCount);
    t.fromPatrons = n(r.patrons);
  }
  for (const t of map.values()) t.fromMembers = t.collected - t.fromChurch - t.fromPatrons;
  return map;
}

export const emptyTotals = (): EventTotals => ({ ...EMPTY });

/** Spending by item, from the breakdowns, plus M-PESA charges and what isn't accounted for yet. */
export async function spendingByItem(db: Db, opts: { eventId?: number; from?: Date; to?: Date } = {}) {
  const where = and(
    opts.eventId != null ? eq(paymentsOut.eventId, opts.eventId) : undefined,
    window(paymentsOut.paidAt, opts.from, opts.to),
  );
  const [items, totals] = await Promise.all([
    db
      .select({ item: outBreakdown.item, total: sql<string>`sum(${outBreakdown.amount})` })
      .from(outBreakdown)
      .innerJoin(paymentsOut, eq(paymentsOut.id, outBreakdown.paymentOutId))
      .where(where)
      .groupBy(outBreakdown.item),
    db
      .select({
        amount: sql<string>`coalesce(sum(${paymentsOut.amount}), 0)`,
        fees: sql<string>`coalesce(sum(${paymentsOut.fee}), 0)`,
      })
      .from(paymentsOut)
      .where(where),
  ]);
  const rows = items.map((r) => ({ item: r.item, amount: n(r.total) })).sort((a, b) => b.amount - a.amount);
  const accounted = rows.reduce((s, r) => s + r.amount, 0);
  const amount = n(totals[0]?.amount);
  return { items: rows, fees: n(totals[0]?.fees), unaccounted: Math.max(0, amount - accounted), total: amount + n(totals[0]?.fees) };
}

