// Transactions, allocations, cash deposits and account balances.
// Drizzle queries only: no business rules here.

import { and, eq, inArray, lt, ne, sql } from "drizzle-orm";
import type { Db } from "@/db/client";
import { accounts, allocations, cashDeposits, categories, transactions } from "@/db/schema";

type TransactionInsert = typeof transactions.$inferInsert;
type AllocationInsert = typeof allocations.$inferInsert;
type TransactionType = TransactionInsert["type"];

const n = (v: unknown) => (v == null ? 0 : Number(v));

export async function insertTransaction(db: Db, values: TransactionInsert) {
  const [row] = await db.insert(transactions).values(values).returning();
  return row!;
}

export async function transactionById(db: Db, id: number, { lock = false } = {}) {
  const q = db.select().from(transactions).where(eq(transactions.id, id));
  const [row] = lock ? await q.for("update") : await q;
  return row ?? null;
}

export async function transactionsByIds(db: Db, ids: number[], { lock = false } = {}) {
  if (!ids.length) return [];
  const q = db.select().from(transactions).where(inArray(transactions.id, ids));
  return lock ? q.for("update") : q;
}

/** The duplicate rule (§5.3): receipt + type + amount + direction. */
export async function findDuplicate(db: Db, receipt: string, type: TransactionType, amount: number, dir: "in" | "out") {
  const [row] = await db
    .select({
      id: transactions.id,
      occurredAt: transactions.occurredAt,
      amount: transactions.amount,
      counterpartyName: transactions.counterpartyName,
      direction: transactions.direction,
      status: transactions.status,
    })
    .from(transactions)
    .where(and(eq(transactions.mpesaReceipt, receipt), eq(transactions.type, type), eq(transactions.amount, amount), eq(transactions.direction, dir)));
  return row ?? null;
}

/** Of these receipts, the ones already recorded (any type): to warn before a pasted SMS is entered twice. */
export async function recordedReceipts(db: Db, receipts: string[]) {
  if (!receipts.length) return [];
  const rows = await db.selectDistinct({ receipt: transactions.mpesaReceipt }).from(transactions).where(inArray(transactions.mpesaReceipt, receipts));
  return rows.map((r) => r.receipt!);
}

export async function updateTransaction(db: Db, id: number, values: Partial<TransactionInsert>) {
  await db.update(transactions).set(values).where(eq(transactions.id, id));
}

export async function insertAllocations(db: Db, rows: AllocationInsert[]) {
  if (rows.length) await db.insert(allocations).values(rows);
}

export async function deleteAllocations(db: Db, transactionId: number) {
  return db.delete(allocations).where(eq(allocations.transactionId, transactionId)).returning();
}

export async function allocationsOf(db: Db, transactionId: number) {
  return db
    .select({ id: allocations.id, memberId: allocations.memberId, activityId: allocations.activityId, amount: allocations.amount, category: categories.slug })
    .from(allocations)
    .innerJoin(categories, eq(categories.id, allocations.categoryId))
    .where(eq(allocations.transactionId, transactionId));
}

export async function linkCashDeposit(db: Db, depositTransactionId: number, cashTransactionIds: number[]) {
  if (cashTransactionIds.length)
    await db.insert(cashDeposits).values(cashTransactionIds.map((cashTransactionId) => ({ depositTransactionId, cashTransactionId })));
}

export async function alreadyDeposited(db: Db, cashTransactionIds: number[]) {
  if (!cashTransactionIds.length) return [];
  return db.select().from(cashDeposits).where(inArray(cashDeposits.cashTransactionId, cashTransactionIds));
}

/** Balance per account: opening balance + money in − money out (group money only). `before`: the balance at that moment. */
export async function accountBalances(db: Db, before?: Date) {
  const rows = await db
    .select({
      slug: accounts.slug,
      name: accounts.name,
      detail: accounts.detail,
      balance: sql<string>`${accounts.openingBalance} + COALESCE(SUM(CASE WHEN ${transactions.direction} = 'in' THEN ${transactions.amount} ELSE -${transactions.amount} END), 0)`,
    })
    .from(accounts)
    .leftJoin(
      transactions,
      and(eq(transactions.accountId, accounts.id), ne(transactions.status, "not_group"), before ? lt(transactions.occurredAt, before) : undefined),
    )
    .groupBy(accounts.id)
    .orderBy(accounts.id);
  return rows.map((r) => ({ slug: r.slug, name: r.name, detail: r.detail, balance: n(r.balance) }));
}

/**
 * Allocations with no activity: money into the kitty (donations, general church support) and
 * kitty spending (welfare, supplies, fees not tied to an activity), newest first.
 */
export async function kittyAllocations(db: Db) {
  const rows = await db
    .select({
      transactionId: transactions.id,
      occurredAt: transactions.occurredAt,
      direction: transactions.direction,
      counterparty: transactions.counterpartyName,
      note: transactions.note,
      type: transactions.type,
      /** For an M-PESA charge: who the money it was charged on went to. */
      paidTo: sql<string | null>`(SELECT p.counterparty_name FROM transactions p WHERE p.id = ${transactions.parentTransactionId})`,
      categorySlug: categories.slug,
      category: categories.name,
      amount: allocations.amount,
    })
    .from(allocations)
    .innerJoin(transactions, eq(transactions.id, allocations.transactionId))
    .innerJoin(categories, eq(categories.id, allocations.categoryId))
    .where(and(ne(transactions.status, "not_group"), sql`${allocations.activityId} IS NULL`, eq(categories.kitty, true)))
    .orderBy(sql`${transactions.occurredAt} DESC`);
  return rows.map((r) => ({ ...r, amount: n(r.amount) }));
}

/** Money in still waiting in To sort (`before`: received before then). */
export async function unsortedInTotal(db: Db, before?: Date) {
  return unsortedTotal(db, "in", before);
}

/** Money out not sorted yet (only possible once statements are imported). */
export async function unsortedOutTotal(db: Db, before?: Date) {
  return unsortedTotal(db, "out", before);
}

async function unsortedTotal(db: Db, direction: "in" | "out", before?: Date) {
  const [row] = await db
    .select({ amount: sql<string>`COALESCE(SUM(${transactions.amount}), 0)` })
    .from(transactions)
    .where(and(eq(transactions.status, "unsorted"), eq(transactions.direction, direction), before ? lt(transactions.occurredAt, before) : undefined));
  return n(row?.amount);
}

/** What the accounts held on the day Hazina started keeping the books. */
export async function openingBalances(db: Db) {
  const rows = await db.select({ amount: accounts.openingBalance, on: accounts.openingDate, createdAt: accounts.createdAt }).from(accounts);
  return rows.map((r) => ({ amount: n(r.amount), on: r.on, createdAt: r.createdAt }));
}
