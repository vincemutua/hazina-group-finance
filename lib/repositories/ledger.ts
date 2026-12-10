import { asc, eq } from "drizzle-orm";
import type { Db } from "@/db/client";
import { cashDeposits, events, outBreakdown, paymentMembers, paymentsIn, paymentsOut, people } from "@/db/schema";
import { eatMonth, eatToday, shiftMonth } from "@/lib/format";
import { openingBalance } from "@/lib/repositories/totals";
import { PURPOSE_LABEL, type Purpose } from "@/lib/validation/schemas";

/**
 * Every shilling in and out, as one list (requirements §9.2). The kitty is the M-PESA line:
 *   money in by M-PESA      +amount
 *   money in as cash         cash on hand until deposited
 *   cash deposited          +amount (a transfer, never new income)
 *   money out by M-PESA     −(amount + charge)
 *   money out in cash        from cash on hand
 */
export type Entry = {
  key: string;
  kind: "in" | "out" | "deposit";
  id: number;
  at: Date;
  day: string;
  month: string;
  amount: number;
  fee: number;
  method: "mpesa" | "cash";
  name: string;
  label: string;
  purpose: Purpose | null;
  eventId: number | null;
  eventName: string | null;
  ref: string | null;
  note: string | null;
  thirdParty: boolean;
  covers: { name: string; amount: number }[];
  throughPerson: boolean;
  breakdown: { item: string; provider: string | null; amount: number }[];
  deposited: boolean;
  /** What this entry did to the kitty (the line) and to cash on hand. */
  kittyEffect: number;
  cashEffect: number;
};

export async function loadLedger(db: Db) {
  const [opening, ins, outs, deps, evs, covers, rows] = await Promise.all([
    openingBalance(db),
    db.select().from(paymentsIn).orderBy(asc(paymentsIn.paidAt)),
    db.select().from(paymentsOut).orderBy(asc(paymentsOut.paidAt)),
    db.select().from(cashDeposits).orderBy(asc(cashDeposits.depositedAt)),
    db.select({ id: events.id, name: events.name }).from(events),
    db.select({ paymentId: paymentMembers.paymentId, name: people.fullName, amount: paymentMembers.amount }).from(paymentMembers).innerJoin(people, eq(people.id, paymentMembers.personId)),
    db.select().from(outBreakdown).orderBy(asc(outBreakdown.position)),
  ]);
  const eventName = new Map(evs.map((e) => [e.id, e.name]));
  const base = (at: Date) => ({ at, day: eatToday(at), month: eatMonth(at) });

  const entries: Entry[] = [
    ...ins.map((p): Entry => {
      const ev = p.eventId ? (eventName.get(p.eventId) ?? null) : null;
      return {
        key: `in-${p.id}`,
        kind: "in",
        id: p.id,
        ...base(p.paidAt),
        amount: p.amount,
        fee: 0,
        method: p.method,
        name: p.payerName,
        label: ev ?? PURPOSE_LABEL[p.purpose],
        purpose: p.purpose,
        eventId: p.eventId,
        eventName: ev,
        ref: p.mpesaRef,
        note: p.note,
        thirdParty: p.thirdParty,
        covers: covers.filter((c) => c.paymentId === p.id).map((c) => ({ name: c.name, amount: c.amount })),
        throughPerson: false,
        breakdown: [],
        deposited: !!p.depositId,
        kittyEffect: p.method === "mpesa" ? p.amount : 0,
        cashEffect: p.method === "cash" ? p.amount : 0,
      };
    }),
    ...outs.map((o): Entry => {
      const ev = o.eventId ? (eventName.get(o.eventId) ?? null) : null;
      const bd = rows.filter((r) => r.paymentOutId === o.id).map((r) => ({ item: r.item, provider: r.provider, amount: r.amount }));
      const what = o.throughPerson ? "Through a person" : (bd[0]?.item ?? "Money out");
      return {
        key: `out-${o.id}`,
        kind: "out",
        id: o.id,
        ...base(o.paidAt),
        amount: o.amount,
        fee: o.fee,
        method: o.method,
        name: o.recipientName,
        label: ev ? `${ev} · ${what}` : what,
        purpose: null,
        eventId: o.eventId,
        eventName: ev,
        ref: o.mpesaRef,
        note: o.note,
        thirdParty: false,
        covers: [],
        throughPerson: o.throughPerson,
        breakdown: bd,
        deposited: false,
        kittyEffect: o.method === "mpesa" ? -(o.amount + o.fee) : 0,
        cashEffect: o.method === "cash" ? -(o.amount + o.fee) : 0,
      };
    }),
    ...deps.map(
      (d): Entry => ({
        key: `dep-${d.id}`,
        kind: "deposit",
        id: d.id,
        ...base(d.depositedAt),
        amount: d.amount,
        fee: 0,
        method: "cash",
        name: "Cash deposited",
        label: "Cash on hand → M-PESA",
        purpose: null,
        eventId: null,
        eventName: null,
        ref: d.mpesaRef,
        note: d.note,
        thirdParty: false,
        covers: [],
        throughPerson: false,
        breakdown: [],
        deposited: true,
        kittyEffect: d.amount,
        cashEffect: -d.amount,
      }),
    ),
  ].sort((a, b) => a.at.getTime() - b.at.getTime() || a.key.localeCompare(b.key));

  return { opening, entries };
}

export type MonthPoint = { month: string; moneyIn: number; moneyOut: number; kitty: number };

/** Per month: money in, money out (with charges), and the kitty at the month's end. */
export function monthly(ledger: Awaited<ReturnType<typeof loadLedger>>, months: number, now = new Date()): MonthPoint[] {
  const last = eatMonth(now);
  const list = Array.from({ length: months }, (_, i) => shiftMonth(last, i - months + 1));
  let kitty = ledger.opening;
  let i = 0;
  const es = ledger.entries;
  // Everything before the first month shown.
  while (i < es.length && es[i]!.month < list[0]!) kitty += es[i++]!.kittyEffect;
  return list.map((month) => {
    let moneyIn = 0;
    let moneyOut = 0;
    while (i < es.length && es[i]!.month === month) {
      const e = es[i++]!;
      kitty += e.kittyEffect;
      if (e.kind === "in") moneyIn += e.amount;
      if (e.kind === "out") moneyOut += e.amount + e.fee;
    }
    return { month, moneyIn, moneyOut, kitty };
  });
}

/** Kitty and cash on hand now. */
export function balancesNow(ledger: Awaited<ReturnType<typeof loadLedger>>) {
  const kitty = ledger.opening + ledger.entries.reduce((s, e) => s + e.kittyEffect, 0);
  const cashOnHand = ledger.entries.reduce((s, e) => s + e.cashEffect, 0);
  return { kitty, cashOnHand };
}

/** Running total of money in for one event, one point per day (the mini chart). */
export function eventSeries(ledger: Awaited<ReturnType<typeof loadLedger>>, eventId: number) {
  const byDay = new Map<string, number>();
  for (const e of ledger.entries) if (e.kind === "in" && e.eventId === eventId) byDay.set(e.day, (byDay.get(e.day) ?? 0) + e.amount);
  let total = 0;
  return [...byDay].map(([day, amount]) => ({ day, amount, total: (total += amount) }));
}

