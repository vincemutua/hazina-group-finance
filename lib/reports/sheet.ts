// Reports (requirements §8): number sheets, not essays.
//
// A monthly sheet: kitty opening → closing, money in by source, money out by item, the events
// and collections that month, and the balance check. 3, 6 and 12-month reports are the monthly
// sheets added together. A quiet month still gets a one-line report.

import { and, eq, gte, inArray, lt, ne, or, sql } from "drizzle-orm";
import type { Db } from "@/db/client";
import { events, paymentMembers, paymentsIn, paymentsOut, people } from "@/db/schema";
import { eatMonth, formatKsh, formatMonth, monthRange, shiftMonth } from "@/lib/format";
import { balancesAt, eventTotals, spendingByItem } from "@/lib/repositories/totals";
import { describeCheck, latestCheck } from "@/lib/services/balance";

const n = (v: unknown) => (v == null ? 0 : Number(v));

export const SOURCES = ["registration", "event", "collection", "patrons", "church", "donation"] as const;
export type Source = (typeof SOURCES)[number];
export const SOURCE_LABEL: Record<Source, string> = {
  registration: "Registration",
  event: "Events",
  collection: "Collections (members)",
  patrons: "Patrons and matrons",
  church: "Church support",
  donation: "Donations",
};

export type MonthlySheet = {
  month: string;
  /** The month isn't over yet: figures so far. */
  partial: boolean;
  opening: number;
  closing: number;
  cashOnHand: { start: number; end: number };
  moneyIn: { total: number; bySource: { source: Source; label: string; amount: number }[] };
  moneyOut: { total: number; byItem: { item: string; amount: number }[] };
  events: { id: number; name: string; type: "registration" | "event" | "collection"; collected: number; spent: number; result: number; paidCount: number; closed: boolean }[];
  check: { actual: number; hazina: number; difference: number; text: string; checkedAt: string } | null;
  quiet: boolean;
  /** "No activity in March 2026 · Kitty: Ksh 13,400" for a quiet month. */
  oneLine: string;
};

export async function buildMonthlySheet(db: Db, month: string, now = new Date()): Promise<MonthlySheet> {
  const { from, to: monthEnd } = monthRange(month);
  const partial = month === eatMonth(now);
  const to = partial ? now : monthEnd;
  const inWindow = and(gte(paymentsIn.paidAt, from), lt(paymentsIn.paidAt, to));

  const [start, end, byPurpose, patrons, spending, outCount, eventIds, check] = await Promise.all([
    balancesAt(db, from),
    balancesAt(db, to),
    db
      .select({ purpose: paymentsIn.purpose, total: sql<string>`coalesce(sum(${paymentsIn.amount}), 0)` })
      .from(paymentsIn)
      .where(inWindow)
      .groupBy(paymentsIn.purpose),
    db
      .select({ total: sql<string>`coalesce(sum(${paymentMembers.amount}), 0)` })
      .from(paymentMembers)
      .innerJoin(paymentsIn, eq(paymentsIn.id, paymentMembers.paymentId))
      .innerJoin(people, eq(people.id, paymentMembers.personId))
      .where(and(inWindow, eq(paymentsIn.purpose, "collection"), ne(people.role, "member"))),
    spendingByItem(db, { from, to }),
    db
      .select({ c: sql<string>`count(*)` })
      .from(paymentsOut)
      .where(and(gte(paymentsOut.paidAt, from), lt(paymentsOut.paidAt, to))),
    // Events with money in or out this month, or dated this month.
    db
      .selectDistinct({ id: events.id })
      .from(events)
      .leftJoin(paymentsIn, and(eq(paymentsIn.eventId, events.id), inWindow))
      .leftJoin(paymentsOut, and(eq(paymentsOut.eventId, events.id), gte(paymentsOut.paidAt, from), lt(paymentsOut.paidAt, to)))
      .where(
        and(
          ne(events.state, "cancelled"),
          or(sql`${paymentsIn.id} IS NOT NULL`, sql`${paymentsOut.id} IS NOT NULL`, and(gte(events.eventDate, `${month}-01`), lt(events.eventDate, `${shiftMonth(month, 1)}-01`))),
        ),
      ),
    latestCheck(db, month),
  ]);

  const purpose = (p: string) => n(byPurpose.find((r) => r.purpose === p)?.total);
  const patronTotal = n(patrons[0]?.total);
  const amounts: Record<Source, number> = {
    registration: purpose("registration"),
    event: purpose("event"),
    collection: purpose("collection") - patronTotal,
    patrons: patronTotal,
    church: purpose("church"),
    donation: purpose("donation"),
  };
  const bySource = SOURCES.map((s) => ({ source: s, label: SOURCE_LABEL[s], amount: amounts[s] })).filter((r) => r.amount > 0);
  const inTotal = bySource.reduce((s, r) => s + r.amount, 0);

  const byItem = [
    ...spending.items,
    ...(spending.fees ? [{ item: "M-PESA charges", amount: spending.fees }] : []),
    ...(spending.unaccounted ? [{ item: "Not yet accounted for", amount: spending.unaccounted }] : []),
  ];

  const ids = eventIds.map((e) => e.id);
  const [evRows, totals] = ids.length
    ? await Promise.all([db.select().from(events).where(inArray(events.id, ids)), eventTotals(db, ids)])
    : [[], new Map()];
  const evs = evRows
    .sort((a, b) => a.eventDate.localeCompare(b.eventDate))
    .map((e) => {
      const t = totals.get(e.id);
      const collected = t?.collected ?? 0;
      const spent = t?.spent ?? 0;
      return { id: e.id, name: e.name, type: e.type, collected, spent, result: collected - spent, paidCount: t?.paidCount ?? 0, closed: !!e.closedAt };
    });

  const quiet = inTotal === 0 && n(outCount[0]?.c) === 0;
  return {
    month,
    partial,
    opening: start.kitty,
    closing: end.kitty,
    cashOnHand: { start: start.cashOnHand, end: end.cashOnHand },
    moneyIn: { total: inTotal, bySource },
    moneyOut: { total: spending.total, byItem },
    events: evs,
    check: check ? { actual: check.actualBalance, hazina: check.hazinaBalance, difference: check.difference, text: describeCheck(check.difference), checkedAt: check.checkedAt.toISOString() } : null,
    quiet,
    oneLine: quiet
      ? `No activity in ${formatMonth(month)} · Kitty: ${formatKsh(end.kitty, { decimals: false })}`
      : `${formatMonth(month)} · in ${formatKsh(inTotal, { decimals: false })} · out ${formatKsh(spending.total, { decimals: false })} · kitty ${formatKsh(end.kitty, { decimals: false })}`,
  };
}

export type RangeReport = ReturnType<typeof addUp>;

/** 3, 6 or 12 months ending with `month`: the monthly sheets added together. */
export async function buildRange(db: Db, month: string, months: number, now = new Date()) {
  const list = Array.from({ length: months }, (_, i) => shiftMonth(month, i - months + 1));
  const sheets: MonthlySheet[] = [];
  for (const m of list) sheets.push(await buildMonthlySheet(db, m, now)); // one at a time: kind to a remote database
  return addUp(sheets);
}

export function addUp(sheets: MonthlySheet[]) {
  const sum = <K extends string>(rows: { key: K; label: string; amount: number }[]) => {
    const map = new Map<K, { key: K; label: string; amount: number }>();
    for (const r of rows) map.set(r.key, { ...r, amount: (map.get(r.key)?.amount ?? 0) + r.amount });
    return [...map.values()].sort((a, b) => b.amount - a.amount);
  };
  const first = sheets[0]!;
  const last = sheets.at(-1)!;
  return {
    from: first.month,
    to: last.month,
    sheets,
    opening: first.opening,
    closing: last.closing,
    moneyIn: {
      total: sheets.reduce((s, x) => s + x.moneyIn.total, 0),
      bySource: sum(sheets.flatMap((x) => x.moneyIn.bySource.map((r) => ({ key: r.source, label: r.label, amount: r.amount })))),
    },
    moneyOut: {
      total: sheets.reduce((s, x) => s + x.moneyOut.total, 0),
      byItem: sum(sheets.flatMap((x) => x.moneyOut.byItem.map((r) => ({ key: r.item, label: r.item, amount: r.amount })))),
    },
    trend: sheets.map((x) => ({ month: x.month, moneyIn: x.moneyIn.total, moneyOut: x.moneyOut.total, kitty: x.closing })),
  };
}
