import "server-only";
import { asc, eq, inArray, ne } from "drizzle-orm";
import { events, outBreakdown, paymentMembers, paymentsIn, paymentsOut, people } from "@/db/schema";
import { eventStatus, type EventStatus, type EventTab } from "@/lib/events/status";
import { eatToday } from "@/lib/format";
import { allProviders } from "@/lib/services/money-out";
import { compareBudget, getBudget } from "@/lib/services/events";
import { balancesAt, emptyTotals, eventTotals, spendingByItem, type EventTotals } from "@/lib/repositories/totals";
import { readDb } from "./read";

type EventRow = typeof events.$inferSelect;
export type EventCardData = EventRow & { totals: EventTotals; status: EventStatus; tab: EventTab };

/** Events and collections for the Events page (registration lives under Members). */
export async function listEvents(): Promise<EventCardData[]> {
  const db = await readDb();
  const rows = await db.select().from(events).where(ne(events.type, "registration")).orderBy(asc(events.eventDate));
  const totals = await eventTotals(db, rows.map((e) => e.id));
  const today = eatToday();
  return rows.map((e) => {
    const t = totals.get(e.id) ?? emptyTotals();
    return { ...e, totals: t, ...eventStatus(e, t.payments + (t.spent > 0 ? 1 : 0), today) };
  });
}

/** Everything the event page shows (requirements §9.3). */
export async function getEventDetail(id: number) {
  const db = await readDb();
  const [e] = await db.select().from(events).where(eq(events.id, id));
  if (!e) return null;

  const [ins, outs, items, totalsMap, balances, provs, budget] = await Promise.all([
    db.select().from(paymentsIn).where(eq(paymentsIn.eventId, id)).orderBy(asc(paymentsIn.paidAt), asc(paymentsIn.id)),
    db.select().from(paymentsOut).where(eq(paymentsOut.eventId, id)).orderBy(asc(paymentsOut.paidAt), asc(paymentsOut.id)),
    spendingByItem(db, { eventId: id }),
    eventTotals(db, [id]),
    balancesAt(db),
    allProviders(db),
    getBudget(db, id),
  ]);
  const totals = totalsMap.get(id) ?? emptyTotals();

  const [covered, rows] = await Promise.all([
    ins.length
      ? db
          .select({ paymentId: paymentMembers.paymentId, personId: people.id, name: people.fullName, role: people.role, amount: paymentMembers.amount })
          .from(paymentMembers)
          .innerJoin(people, eq(people.id, paymentMembers.personId))
          .where(inArray(paymentMembers.paymentId, ins.map((p) => p.id)))
      : [],
    outs.length
      ? db.select().from(outBreakdown).where(inArray(outBreakdown.paymentOutId, outs.map((p) => p.id))).orderBy(asc(outBreakdown.position))
      : [],
  ]);

  // Who has paid, oldest to newest: one line per person covered.
  const paid = ins.flatMap((p) =>
    covered
      .filter((c) => c.paymentId === p.id)
      .map((c) => ({ personId: c.personId, name: c.name, role: c.role, amount: c.amount, paidAt: p.paidAt, payer: p.thirdParty ? p.payerName : null, method: p.method })),
  );
  const church = ins.filter((p) => p.purpose === "church").map((p) => ({ id: p.id, payer: p.payerName, amount: p.amount, paidAt: p.paidAt }));
  const others = ins
    .filter((p) => p.purpose !== "church" && !covered.some((c) => c.paymentId === p.id))
    .map((p) => ({ id: p.id, payer: p.payerName, amount: p.amount, paidAt: p.paidAt }));

  // Payments over time: the running total, one point per day.
  const byDay = new Map<string, number>();
  for (const p of ins) {
    const day = eatToday(p.paidAt);
    byDay.set(day, (byDay.get(day) ?? 0) + p.amount);
  }
  let running = 0;
  const series = [...byDay].map(([day, amount]) => ({ day, amount, total: (running += amount) }));

  const moneyOut = outs.map((o) => {
    const breakdown = rows.filter((r) => r.paymentOutId === o.id).map((r) => ({ item: r.item, provider: r.provider ?? "", amount: r.amount }));
    const accounted = breakdown.reduce((s, r) => s + r.amount, 0);
    return { ...o, breakdown, unaccounted: o.amount - accounted };
  });

  const today = eatToday();
  const { status, tab } = eventStatus(e, totals.payments + outs.length, today);
  const result = totals.collected - totals.spent;
  return {
    event: e,
    status,
    tab,
    totals,
    paid,
    church,
    others,
    series,
    moneyOut,
    items,
    remaining: result,
    budget: budget.map((b) => ({ item: b.item, amount: b.amount })),
    budgetVsActual: compareBudget(budget, items),
    providers: provs.map((p) => ({ name: p.name, item: p.usualItem })),
    costPerPerson: totals.paidCount ? Math.round(totals.spent / totals.paidCount) : null,
    /** What closing would show now: kitty before → after. */
    closePreview: { kittyBefore: balances.kitty - result, kittyAfter: balances.kitty, result },
  };
}

export type EventDetail = NonNullable<Awaited<ReturnType<typeof getEventDetail>>>;

/** For the edit form. */
export async function getEventForEdit(id: number) {
  const db = await readDb();
  const [e] = await db.select().from(events).where(eq(events.id, id));
  return e ?? null;
}
