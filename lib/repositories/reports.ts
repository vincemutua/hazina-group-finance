// Queries behind the reports: transactions in a period with what they were for, and cash not
// yet deposited. Drizzle queries only: no business rules here.

import { and, asc, eq, gte, inArray, isNull, lt, ne, sql } from "drizzle-orm";
import type { Db } from "@/db/client";
import { accounts, activities, activityServices, allocations, cashDeposits, categories, members, payers, transactions } from "@/db/schema";

const n = (v: unknown) => (v == null ? 0 : Number(v));
const live = ne(transactions.status, "not_group");

/** Group transactions that happened in [from, to), oldest first. */
export async function transactionsBetween(db: Db, from: Date, to: Date) {
  const rows = await db
    .select({
      id: transactions.id,
      occurredAt: transactions.occurredAt,
      account: accounts.slug,
      receipt: transactions.mpesaReceipt,
      direction: transactions.direction,
      type: transactions.type,
      status: transactions.status,
      amount: transactions.amount,
      counterparty: transactions.counterpartyName,
      note: transactions.note,
      parentId: transactions.parentTransactionId,
    })
    .from(transactions)
    .innerJoin(accounts, eq(accounts.id, transactions.accountId))
    .where(and(live, gte(transactions.occurredAt, from), lt(transactions.occurredAt, to)))
    .orderBy(asc(transactions.occurredAt), asc(transactions.id));
  return rows.map((r) => ({ ...r, amount: n(r.amount) }));
}

/** What each of these transactions was for: one row per allocation. */
export async function allocationsFor(db: Db, transactionIds: number[]) {
  if (!transactionIds.length) return [];
  const rows = await db
    .select({
      transactionId: allocations.transactionId,
      amount: allocations.amount,
      isLate: allocations.isLate,
      categorySlug: categories.slug,
      category: categories.name,
      categoryKind: categories.kind,
      activityId: allocations.activityId,
      activity: activities.name,
      service: activityServices.name,
      member: members.fullName,
    })
    .from(allocations)
    .innerJoin(categories, eq(categories.id, allocations.categoryId))
    .leftJoin(activities, eq(activities.id, allocations.activityId))
    .leftJoin(activityServices, eq(activityServices.id, allocations.activityServiceId))
    .leftJoin(members, eq(members.id, allocations.memberId))
    .where(inArray(allocations.transactionId, transactionIds))
    .orderBy(asc(allocations.id));
  return rows.map((r) => ({ ...r, amount: n(r.amount) }));
}

/** Every payment and cost recorded against an activity, oldest first: one row per allocation. */
export async function activityMoney(db: Db, activityId: number) {
  const rows = await db
    .select({
      transactionId: transactions.id,
      occurredAt: transactions.occurredAt,
      receipt: transactions.mpesaReceipt,
      direction: transactions.direction,
      type: transactions.type,
      who: transactions.counterpartyName,
      note: transactions.note,
      amount: allocations.amount,
      isLate: allocations.isLate,
      category: categories.name,
      categorySlug: categories.slug,
      service: activityServices.name,
      member: members.fullName,
    })
    .from(allocations)
    .innerJoin(transactions, eq(transactions.id, allocations.transactionId))
    .innerJoin(categories, eq(categories.id, allocations.categoryId))
    .leftJoin(activityServices, eq(activityServices.id, allocations.activityServiceId))
    .leftJoin(members, eq(members.id, allocations.memberId))
    .where(and(live, eq(allocations.activityId, activityId)))
    .orderBy(asc(transactions.occurredAt), asc(allocations.id));
  return rows.map((r) => ({ ...r, amount: n(r.amount) }));
}

/** Cash received and recorded but not yet deposited to the group wallet. */
export async function undepositedCash(db: Db) {
  const rows = await db
    .select({ id: transactions.id, occurredAt: transactions.occurredAt, amount: transactions.amount, from: transactions.counterpartyName })
    .from(transactions)
    .innerJoin(accounts, eq(accounts.id, transactions.accountId))
    .leftJoin(cashDeposits, eq(cashDeposits.cashTransactionId, transactions.id))
    .where(and(live, eq(accounts.slug, "cash"), eq(transactions.type, "payment_in"), eq(transactions.direction, "in"), isNull(cashDeposits.cashTransactionId)))
    .orderBy(asc(transactions.occurredAt));
  return rows.map((r) => ({ ...r, amount: n(r.amount) }));
}

/** Payments still waiting in To sort, oldest first. */
export async function unsortedPayments(db: Db) {
  const rows = await db
    .select({ id: transactions.id, occurredAt: transactions.occurredAt, amount: transactions.amount, from: transactions.counterpartyName, receipt: transactions.mpesaReceipt })
    .from(transactions)
    .where(and(eq(transactions.status, "unsorted"), eq(transactions.direction, "in")))
    .orderBy(asc(transactions.occurredAt));
  return rows.map((r) => ({ ...r, amount: n(r.amount) }));
}

/** First and last day with a group transaction (for the list of monthly reports). */
export async function transactionSpan(db: Db) {
  const [row] = await db
    .select({ first: sql<Date | string | null>`MIN(${transactions.occurredAt})`, last: sql<Date | string | null>`MAX(${transactions.occurredAt})` })
    .from(transactions)
    .where(live);
  return { first: row?.first ? new Date(row.first) : null, last: row?.last ? new Date(row.last) : null };
}

/** Members on the books (active), and how many payers. */
export async function peopleCounts(db: Db) {
  const [[m], [p]] = await Promise.all([
    db.select({ n: sql<number>`count(*)::int` }).from(members).where(eq(members.active, true)),
    db.select({ n: sql<number>`count(*)::int` }).from(payers),
  ]);
  return { members: m?.n ?? 0, payers: p?.n ?? 0 };
}
