// Monthly balance check (requirements §10.1c): the treasurer types the real balance (from the
// M-PESA app or the last SMS, or the cash counted) and Hazina compares it with its own figure.
// A match marks the month Balanced; a difference is flagged so the missing or mistyped entry
// can be found before the leaders' meeting.

import type { Db } from "@/db/client";
import * as repo from "@/lib/repositories/balance";
import { accountBalances } from "@/lib/repositories/transactions";
import { accountBySlug, type AccountSlug } from "@/lib/repositories/reference";
import { requireNotFuture, ServiceError } from "./result";

export type BalanceStatus = "balanced" | "difference" | "explained";

/**
 * Hazina's balance for an account at a moment. M-PESA times are to the minute, so everything
 * recorded within that minute counts (the SMS balance includes the transaction it reports).
 */
export async function calculatedBalance(db: Db, account: AccountSlug, at: Date) {
  const balances = await accountBalances(db, new Date(at.getTime() + 60_000));
  return balances.find((b) => b.slug === account)?.balance ?? 0;
}

/** "Ksh 57 short: …" for the treasurer; null when it matches. Difference = actual − calculated. */
export function describeDifference(difference: number, account: AccountSlug): string | null {
  if (difference === 0) return null;
  const ksh = `Ksh ${(Math.abs(difference) / 100).toLocaleString("en-KE", { maximumFractionDigits: 2 })}`;
  const where = account === "cash" ? "cash counted" : "M-PESA balance";
  return difference < 0
    ? `${ksh} short: the ${where} is lower than Hazina's. Money out (an expense or an M-PESA fee) may be missing, or money in recorded twice or too high.`
    : `${ksh} over: the ${where} is higher than Hazina's. Money in may be missing, or money out recorded too high.`;
}

export async function recordBalanceCheck(
  db: Db,
  input: { account: AccountSlug; checkedAt: Date; actualBalance: number; note?: string | null },
  now = new Date(),
) {
  requireNotFuture(input.checkedAt, now, "checkedAt");
  if (!Number.isInteger(input.actualBalance) || input.actualBalance < 0)
    throw new ServiceError("Enter the balance in shillings (0 or more).", "actualBalance");
  if (input.actualBalance > 100_000_000_00) throw new ServiceError("That balance is too large.", "actualBalance");
  const account = await accountBySlug(db, input.account);
  const calculated = await calculatedBalance(db, input.account, input.checkedAt);
  const difference = input.actualBalance - calculated;
  const row = await repo.insertCheck(db, {
    accountId: account.id,
    checkedAt: input.checkedAt,
    actualBalance: input.actualBalance,
    calculatedBalance: calculated,
    difference,
    note: input.note?.trim() || null,
  });
  return { id: row.id, calculated, difference, message: describeDifference(difference, input.account) };
}

/** The treasurer has found why a difference exists and writes it down: it no longer shows as a problem. */
export async function explainBalanceCheck(db: Db, id: number, note: string) {
  const text = note.trim();
  if (text.length < 3) throw new ServiceError("Say what explains the difference.", "note");
  const check = await repo.checkById(db, id);
  if (!check) throw new ServiceError("That balance check no longer exists.");
  await repo.updateCheck(db, id, { resolved: true, note: text });
}

/**
 * Checks with their status worked out again from today's records: once the missing entry is
 * recorded (dated before the check), the same check shows Balanced. The figures saved at the
 * time are kept too, for the record.
 */
export async function balanceChecks(db: Db, range?: { from: Date; to: Date }, limit?: number) {
  const rows = await repo.listChecks(db, range, limit);
  const out = [];
  for (const r of rows) {
    const account = r.account as AccountSlug;
    const nowCalculated = await calculatedBalance(db, account, r.checkedAt);
    const difference = r.actualBalance - nowCalculated;
    const status: BalanceStatus = difference === 0 ? "balanced" : r.resolved ? "explained" : "difference";
    out.push({ ...r, account, nowCalculated, difference, status, message: describeDifference(difference, account) });
  }
  return out;
}

export type BalanceCheckView = Awaited<ReturnType<typeof balanceChecks>>[number];

/** For the monthly report: the latest check of each account made during the month. */
export async function monthBalance(db: Db, range: { from: Date; to: Date }) {
  const checks = await balanceChecks(db, range, 100);
  const latest = (a: AccountSlug) => checks.find((c) => c.account === a) ?? null;
  const wallet = latest("wallet");
  const cash = latest("cash");
  const balanced = wallet != null && wallet.status !== "difference" && (cash == null || cash.status !== "difference");
  return { wallet, cash, balanced };
}
