// Registration, events and collections (requirements §5, §6).
//
// Closing an event (§6.6): the money never left the line, so nothing moves. Hazina records the
// result: kitty before = kitty now − what the event has left (collected − spent), kitty after =
// kitty now. If spending was more than collected, the kitty covered the gap.

import { and, asc, count, eq } from "drizzle-orm";
import type { Db } from "@/db/client";
import { eventBudget, events, paymentsIn, paymentsOut } from "@/db/schema";
import { tidyItem } from "@/lib/money/split";
import { balancesAt, emptyTotals, eventTotals } from "@/lib/repositories/totals";
import type { EventValues } from "@/lib/validation/schemas";
import { ServiceError } from "./errors";

async function getEvent(db: Db, id: number) {
  const [e] = await db.select().from(events).where(eq(events.id, id));
  if (!e) throw new ServiceError("That event no longer exists.");
  return e;
}

async function paymentCount(db: Db, id: number) {
  const [a] = await db.select({ c: count() }).from(paymentsIn).where(eq(paymentsIn.eventId, id));
  const [b] = await db.select({ c: count() }).from(paymentsOut).where(eq(paymentsOut.eventId, id));
  return { in: a?.c ?? 0, out: b?.c ?? 0 };
}

export async function createEvent(db: Db, input: EventValues) {
  const [e] = await db
    .insert(events)
    .values({ type: input.type, name: input.name, venue: input.venue || null, eventDate: input.eventDate, amountPerPerson: input.amountPerPerson })
    .returning();
  return e!;
}

/** Set up the year's registration (§5): one per year, a fixed fee for every member. */
export async function createRegistration(db: Db, input: { year: number; amountPerPerson: number; date?: string }) {
  const name = `Registration ${input.year}`;
  const [existing] = await db
    .select()
    .from(events)
    .where(and(eq(events.type, "registration"), eq(events.name, name)));
  if (existing) throw new ServiceError(`${name} is already set up.`, "year");
  const [e] = await db
    .insert(events)
    .values({ type: "registration", name, eventDate: input.date ?? `${input.year}-01-01`, amountPerPerson: input.amountPerPerson })
    .returning();
  return e!;
}

export async function updateEvent(db: Db, id: number, input: EventValues) {
  const e = await getEvent(db, id);
  if (e.closedAt) throw new ServiceError(`${e.name} is closed. Reopen it to make changes.`);
  if (input.amountPerPerson !== e.amountPerPerson && e.type === "event" && (await paymentCount(db, id)).in > 0)
    throw new ServiceError("People have already paid, so the amount per person can't change.", "amountPerPerson");
  const [row] = await db
    .update(events)
    .set({ type: e.type === "registration" ? "registration" : input.type, name: input.name, venue: input.venue || null, eventDate: input.eventDate, amountPerPerson: input.amountPerPerson })
    .where(eq(events.id, id))
    .returning();
  return row!;
}

/** Move to a new date; the first date is kept for the record. */
export async function postponeEvent(db: Db, id: number, newDate: string) {
  const e = await getEvent(db, id);
  if (e.closedAt || e.state === "cancelled") throw new ServiceError(`${e.name} can't be postponed now.`);
  if (newDate === e.eventDate) throw new ServiceError("Pick a different date.", "eventDate");
  await db
    .update(events)
    .set({ state: "postponed", originalDate: e.originalDate ?? e.eventDate, eventDate: newDate })
    .where(eq(events.id, id));
}

/**
 * Cancel. Refused once money has been recorded against it: what to do with payments for a
 * cancelled event (refund or keep in the kitty) is a later feature (§11).
 */
export async function cancelEvent(db: Db, id: number) {
  const e = await getEvent(db, id);
  if (e.closedAt) throw new ServiceError(`${e.name} is already closed.`);
  const c = await paymentCount(db, id);
  if (c.in + c.out > 0) throw new ServiceError(`${e.name} already has money recorded against it, so it can't be cancelled yet.`);
  await db.update(events).set({ state: "cancelled" }).where(eq(events.id, id));
}

/** Undo postponed or cancelled. */
export async function restoreEvent(db: Db, id: number) {
  await getEvent(db, id);
  await db.update(events).set({ state: "active" }).where(eq(events.id, id));
}

/** Delete an event added by mistake (only while nothing is recorded against it). */
export async function deleteEvent(db: Db, id: number) {
  const e = await getEvent(db, id);
  const c = await paymentCount(db, id);
  if (c.in + c.out > 0) throw new ServiceError(`${e.name} has money recorded against it, so it can't be deleted.`);
  await db.delete(events).where(eq(events.id, id));
  return e;
}

export async function closeEvent(db: Db, id: number, at = new Date()) {
  return db.transaction(async (raw) => {
    const tx = raw as Db;
    const e = await getEvent(tx, id);
    if (e.closedAt) throw new ServiceError(`${e.name} is already closed.`);
    if (e.state === "cancelled") throw new ServiceError(`${e.name} was cancelled.`);
    const t = (await eventTotals(tx, [id])).get(id) ?? emptyTotals();
    const { kitty } = await balancesAt(tx);
    const result = t.collected - t.spent;
    const kittyBefore = kitty - result;
    await tx.update(events).set({ closedAt: at, kittyBefore, kittyAfter: kitty, state: "active" }).where(eq(events.id, id));
    return { collected: t.collected, spent: t.spent, result, kittyBefore, kittyAfter: kitty };
  });
}

export async function reopenEvent(db: Db, id: number) {
  const e = await getEvent(db, id);
  if (!e.closedAt) throw new ServiceError(`${e.name} is open.`);
  await db.update(events).set({ closedAt: null, kittyBefore: null, kittyAfter: null }).where(eq(events.id, id));
}

/** Refuse recording money against a closed or cancelled event. */
export async function requireOpenEvent(db: Db, id: number) {
  const e = await getEvent(db, id);
  if (e.state === "cancelled") throw new ServiceError(`${e.name} was cancelled.`, "eventId");
  if (e.closedAt) throw new ServiceError(`${e.name} is closed. Reopen it to record more money.`, "eventId");
  return e;
}

/**
 * The planned budget (e.g. what the church shares), replaced as a whole. Same item twice is
 * refused, so planned vs actual lines up item by item.
 */
export async function setBudget(db: Db, id: number, rows: { item: string; amount: number }[]) {
  const e = await getEvent(db, id);
  if (e.closedAt) throw new ServiceError(`${e.name} is closed. Reopen it to change the budget.`);
  const tidy = rows.map((r, position) => ({ eventId: id, item: tidyItem(r.item), amount: r.amount, position }));
  const seen = new Set<string>();
  for (const r of tidy) {
    if (seen.has(r.item.toLowerCase())) throw new ServiceError(`${r.item} is in the budget twice.`, "rows");
    seen.add(r.item.toLowerCase());
  }
  await db.transaction(async (tx) => {
    await tx.delete(eventBudget).where(eq(eventBudget.eventId, id));
    if (tidy.length) await tx.insert(eventBudget).values(tidy);
  });
  return { planned: tidy.reduce((s, r) => s + r.amount, 0) };
}

export async function getBudget(db: Db, id: number) {
  return db.select().from(eventBudget).where(eq(eventBudget.eventId, id)).orderBy(asc(eventBudget.position));
}

/**
 * Planned vs actually spent, item by item. Spent items that weren't planned are listed too;
 * M-PESA charges and money not yet accounted for show as their own lines.
 */
export function compareBudget(
  planned: { item: string; amount: number }[],
  spent: { items: { item: string; amount: number }[]; fees: number; unaccounted: number },
) {
  const key = (s: string) => s.trim().toLowerCase();
  const rows = planned.map((p) => ({ item: p.item, planned: p.amount, spent: spent.items.find((s) => key(s.item) === key(p.item))?.amount ?? 0 }));
  for (const s of spent.items) if (!planned.some((p) => key(p.item) === key(s.item))) rows.push({ item: s.item, planned: 0, spent: s.amount });
  if (spent.fees) rows.push({ item: "M-PESA charges", planned: 0, spent: spent.fees });
  if (spent.unaccounted) rows.push({ item: "Not yet accounted for", planned: 0, spent: spent.unaccounted });
  const total = { planned: rows.reduce((s, r) => s + r.planned, 0), spent: rows.reduce((s, r) => s + r.spent, 0) };
  return { rows, total };
}
