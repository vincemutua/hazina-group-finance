// Activities, their budget lines and participants, and the sums the services need.
// Drizzle queries only: no business rules here.

import { and, asc, eq, gt, inArray, isNull, lt, ne, or, sql } from "drizzle-orm";
import type { Db } from "@/db/client";
import { activities, activityParticipants, activityServices, allocations, members, payerMembers, payers, transactions } from "@/db/schema";

type ActivityInsert = typeof activities.$inferInsert;
type ServiceInsert = Omit<typeof activityServices.$inferInsert, "activityId">;
type ParticipantStatus = (typeof activityParticipants.$inferInsert)["status"];

const n = (v: unknown) => (v == null ? 0 : Number(v));

export async function insertActivity(db: Db, values: ActivityInsert) {
  const [row] = await db.insert(activities).values(values).returning();
  return row!;
}

export async function updateActivityRow(db: Db, id: number, values: Partial<ActivityInsert>) {
  await db.update(activities).set(values).where(eq(activities.id, id));
}

export async function activityById(db: Db, id: number, { lock = false } = {}) {
  const q = db.select().from(activities).where(eq(activities.id, id));
  const [row] = lock ? await q.for("update") : await q;
  return row ?? null;
}

export async function activitiesByIds(db: Db, ids: number[]) {
  if (!ids.length) return [];
  return db.select().from(activities).where(inArray(activities.id, ids));
}

export async function openActivities(db: Db) {
  return db.select().from(activities).where(eq(activities.status, "open")).orderBy(asc(activities.activityDate), asc(activities.id));
}

export async function insertServices(db: Db, activityId: number, services: ServiceInsert[]) {
  if (services.length) await db.insert(activityServices).values(services.map((s) => ({ ...s, activityId })));
}

export async function updateService(db: Db, id: number, values: Partial<ServiceInsert>) {
  await db.update(activityServices).set(values).where(eq(activityServices.id, id));
}

export async function deleteServices(db: Db, ids: number[]) {
  if (ids.length) await db.delete(activityServices).where(inArray(activityServices.id, ids));
}

/** How many cost allocations point at each of these budget items. */
export async function linkedCostsByService(db: Db, ids: number[]) {
  if (!ids.length) return new Map<number, number>();
  const rows = await db
    .select({ id: allocations.activityServiceId, count: sql<number>`count(*)` })
    .from(allocations)
    .where(inArray(allocations.activityServiceId, ids))
    .groupBy(allocations.activityServiceId);
  return new Map(rows.map((r) => [r.id!, n(r.count)]));
}

export async function servicesOf(db: Db, activityId: number) {
  return db.select().from(activityServices).where(eq(activityServices.activityId, activityId)).orderBy(asc(activityServices.position), asc(activityServices.id));
}

export async function serviceById(db: Db, id: number) {
  const [row] = await db.select().from(activityServices).where(eq(activityServices.id, id));
  return row ?? null;
}

/** Add participants; an existing row keeps its status unless `status` should override it. */
export async function upsertParticipants(db: Db, activityId: number, memberIds: number[], status: ParticipantStatus, override = false) {
  if (!memberIds.length) return;
  const q = db.insert(activityParticipants).values(memberIds.map((memberId) => ({ activityId, memberId, status })));
  await (override
    ? q.onConflictDoUpdate({ target: [activityParticipants.activityId, activityParticipants.memberId], set: { status } })
    : q.onConflictDoNothing());
}

export async function participantsOf(db: Db, activityId: number) {
  return db
    .select({ memberId: activityParticipants.memberId, status: activityParticipants.status, fullName: members.fullName })
    .from(activityParticipants)
    .innerJoin(members, eq(members.id, activityParticipants.memberId))
    .where(eq(activityParticipants.activityId, activityId))
    .orderBy(asc(members.fullName));
}

/** Count of allocations already recorded against an activity (fee locking, deleting). */
export async function allocationCount(db: Db, activityId: number) {
  const [row] = await db.select({ n: sql<number>`count(*)::int` }).from(allocations).where(eq(allocations.activityId, activityId));
  return row?.n ?? 0;
}

const live = ne(transactions.status, "not_group");

/** Money in and money out recorded against each activity (sorted, group transactions only). `before`: only money that moved before then. */
export async function activityTotals(db: Db, activityIds?: number[], before?: Date) {
  const rows = await db
    .select({
      activityId: allocations.activityId,
      collected: sql<string>`COALESCE(SUM(${allocations.amount}) FILTER (WHERE ${transactions.direction} = 'in'), 0)`,
      spent: sql<string>`COALESCE(SUM(${allocations.amount}) FILTER (WHERE ${transactions.direction} = 'out'), 0)`,
    })
    .from(allocations)
    .innerJoin(transactions, eq(transactions.id, allocations.transactionId))
    .where(
      and(
        live,
        activityIds ? inArray(allocations.activityId, activityIds.length ? activityIds : [-1]) : sql`${allocations.activityId} IS NOT NULL`,
        before ? lt(transactions.occurredAt, before) : undefined,
      ),
    )
    .groupBy(allocations.activityId);
  return new Map(rows.map((r) => [r.activityId!, { collected: n(r.collected), spent: n(r.spent) }]));
}

/** What each member has paid toward an activity, and whether any of it came after the deadline. */
export async function paidByMember(db: Db, activityId: number) {
  const rows = await db
    .select({
      memberId: allocations.memberId,
      paid: sql<string>`SUM(${allocations.amount})`,
      late: sql<boolean>`BOOL_OR(${allocations.isLate})`,
      lastPaidAt: sql<Date | string>`MAX(${transactions.occurredAt})`,
    })
    .from(allocations)
    .innerJoin(transactions, eq(transactions.id, allocations.transactionId))
    .where(and(live, eq(allocations.activityId, activityId), eq(transactions.direction, "in"), sql`${allocations.memberId} IS NOT NULL`))
    .groupBy(allocations.memberId);
  return rows.map((r) => ({ memberId: r.memberId!, paid: n(r.paid), late: Boolean(r.late), lastPaidAt: new Date(r.lastPaidAt) }));
}

/**
 * Who paid for each member when it wasn't the member themselves (e.g. SALOME MUTUKU for Alice
 * and Gloria), in the order they first paid. A payer counts as "self" when linked to that member
 * as self, or recorded as the member's own payer.
 */
export async function otherPayersByMember(db: Db, activityId: number) {
  const rows = await db
    .select({ memberId: allocations.memberId, name: payers.displayName })
    .from(allocations)
    .innerJoin(transactions, eq(transactions.id, allocations.transactionId))
    .innerJoin(payers, eq(payers.id, transactions.payerId))
    .innerJoin(members, eq(members.id, allocations.memberId))
    .leftJoin(payerMembers, and(eq(payerMembers.payerId, payers.id), eq(payerMembers.memberId, allocations.memberId)))
    .where(
      and(
        live,
        eq(allocations.activityId, activityId),
        eq(transactions.direction, "in"),
        sql`${payerMembers.relationship} IS DISTINCT FROM 'self'`,
        sql`${members.payerId} IS DISTINCT FROM ${payers.id}`,
      ),
    )
    .groupBy(allocations.memberId, payers.id, payers.displayName)
    .orderBy(sql`MIN(${transactions.occurredAt})`);
  const map = new Map<number, string[]>();
  for (const r of rows) map.set(r.memberId!, [...(map.get(r.memberId!) ?? []), r.name]);
  return map;
}

/** Money out per budget line (null = not linked to a service, e.g. M-PESA fees). */
export async function spentByService(db: Db, activityId: number) {
  const rows = await db
    .select({ serviceId: allocations.activityServiceId, spent: sql<string>`SUM(${allocations.amount})` })
    .from(allocations)
    .innerJoin(transactions, eq(transactions.id, allocations.transactionId))
    .where(and(live, eq(allocations.activityId, activityId), eq(transactions.direction, "out")))
    .groupBy(allocations.activityServiceId);
  return new Map(rows.map((r) => [r.serviceId, n(r.spent)]));
}

/** Activities that were open at a moment: open now, or closed after it. */
export async function activitiesOpenAt(db: Db, at: Date) {
  return db
    .select()
    .from(activities)
    .where(or(eq(activities.status, "open"), isNull(activities.closedAt), gt(activities.closedAt, at)))
    .orderBy(asc(activities.activityDate), asc(activities.id));
}

export async function closedActivities(db: Db) {
  return db.select().from(activities).where(eq(activities.status, "closed")).orderBy(asc(activities.closedAt));
}

export async function allActivities(db: Db) {
  return db.select().from(activities).orderBy(asc(activities.activityDate), asc(activities.id));
}

export async function deleteActivityRow(db: Db, id: number) {
  await db.delete(activities).where(eq(activities.id, id));
}

/** The year's registration activity (kind registration, activity date in that year), if any. */
export async function registrationOfYear(db: Db, year: string) {
  const [row] = await db
    .select()
    .from(activities)
    .where(and(eq(activities.kind, "registration"), sql`to_char(${activities.activityDate}, 'YYYY') = ${year}`))
    .orderBy(asc(activities.id))
    .limit(1);
  return row ?? null;
}
