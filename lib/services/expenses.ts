// Money out (requirements §4.2, §10.1): an expense for an activity's budget line, a kitty
// expense, or a refund; plus cash deposits (cash -> group wallet, a transfer, never income).
//
// The M-PESA charge is its own transaction (type fee) sharing the expense's receipt and
// pointing to it, under M-PESA fees. A fee on an activity cost counts toward that activity.
// The payee is remembered with the service it was last used for, so the next cost to them
// can be sorted automatically.

import type { Db } from "@/db/client";
import * as acts from "@/lib/repositories/activities";
import * as people from "@/lib/repositories/people";
import { accountBySlug, categoryMap } from "@/lib/repositories/reference";
import * as txs from "@/lib/repositories/transactions";
import { maskPhone, normalizeName } from "@/lib/names";
import { alreadyRecorded, requireAmount, requireNotFuture, requireReceipt, ServiceError, type EntrySource } from "./result";

export type Channel = "send_money" | "pochi" | "paybill" | "buy_goods" | "cash";

/** Kitty spending categories (money out with no activity). */
export const KITTY_EXPENSE = ["welfare", "supplies", "church-events", "other-expense"] as const;
export type KittyExpense = (typeof KITTY_EXPENSE)[number];

export type RecordExpenseInput = {
  channel: Channel;
  occurredAt: Date;
  receipt?: string | null;
  payeeName: string;
  /** Phone, till, paybill or Pochi number as shown (stored masked). */
  payeeNumber?: string | null;
  amount: number;
  /** M-PESA charge, recorded as its own fee transaction. */
  fee?: number | null;
  note?: string | null;
  /** How it was entered: typed (default), pasted SMS, or a spreadsheet backfill. */
  entrySource?: EntrySource;
  /** "New M-PESA balance is …" from the pasted SMS, kept for the balance check. */
  balanceAfter?: number | null;
} & (
  | { activityId: number; serviceId?: number | null; kittyCategory?: never; refundMemberId?: never }
  | { activityId: number; refundMemberId: number; serviceId?: never; kittyCategory?: never }
  | { kittyCategory: KittyExpense; activityId?: never; serviceId?: never; refundMemberId?: never }
);

export async function recordExpense(db: Db, input: RecordExpenseInput, now = new Date()) {
  requireAmount(input.amount);
  requireNotFuture(input.occurredAt, now);
  const cash = input.channel === "cash";
  const receipt = cash ? null : requireReceipt(input.receipt);
  const payeeName = input.payeeName.trim().replace(/\s+/g, " ");
  if (payeeName.length < 2) throw new ServiceError("Enter who was paid.", "payeeName");
  if (input.fee) {
    if (cash) throw new ServiceError("Cash payments have no M-PESA charge.", "fee");
    requireAmount(input.fee, "fee", "The charge");
  }
  if (!input.activityId && !input.kittyCategory) throw new ServiceError("Pick an activity, or a kitty category.", "activityId");
  if (input.kittyCategory && !KITTY_EXPENSE.includes(input.kittyCategory)) throw new ServiceError("Pick a kitty category.", "kittyCategory");

  return db.transaction(async (raw) => {
    const tx = raw as Db;
    const account = await accountBySlug(tx, cash ? "cash" : "wallet");
    const cats = await categoryMap(tx);
    const cat = (slug: string) => {
      const c = cats.get(slug);
      if (!c) throw new ServiceError(`The "${slug}" category is missing.`);
      return c.id;
    };

    let serviceName: string | null = null;
    if (input.activityId) {
      const a = await acts.activityById(tx, input.activityId);
      if (!a) throw new ServiceError("That activity no longer exists.", "activityId");
      if (a.status === "closed") throw new ServiceError(`${a.name} is closed. Reopen it to record costs for it.`, "activityId");
      if (input.serviceId) {
        const s = await acts.serviceById(tx, input.serviceId);
        if (!s || s.activityId !== a.id) throw new ServiceError("That budget line isn't part of this activity.", "serviceId");
        serviceName = s.name;
      }
      if (input.refundMemberId && !(await people.membersByIds(tx, [input.refundMemberId])).length)
        throw new ServiceError("That member no longer exists.", "refundMemberId");
    }
    const dupe = receipt ? await txs.findDuplicate(tx, receipt, "cost", input.amount, "out") : null;
    if (receipt && dupe) throw alreadyRecorded(receipt, dupe);

    const payee = await people.findOrInsertPayee(tx, {
      displayName: payeeName.toUpperCase(),
      normalizedName: normalizeName(payeeName),
      channel: input.channel,
      numberMasked: input.payeeNumber ? maskNumber(input.payeeNumber) : "",
    });
    if (serviceName && payee.defaultService !== serviceName) await people.setPayeeService(tx, payee.id, serviceName);

    const t = await txs.insertTransaction(tx, {
      source: input.entrySource ?? "manual",
      balanceAfter: cash ? null : (input.balanceAfter ?? null),
      accountId: account.id,
      mpesaReceipt: receipt,
      wallet: cash ? "cash" : "mpesa",
      occurredAt: input.occurredAt,
      direction: "out",
      amount: input.amount,
      counterpartyName: payeeName.toUpperCase(),
      counterpartyPhoneMasked: payee.numberMasked || null,
      type: "cost",
      channel: input.channel,
      payeeId: payee.id,
      status: "sorted",
      sortedAt: now,
      note: input.note?.trim() || null,
    });
    await txs.insertAllocations(tx, [
      {
        transactionId: t.id,
        activityId: input.activityId ?? null,
        activityServiceId: input.serviceId ?? null,
        memberId: input.refundMemberId ?? null,
        categoryId: cat(input.refundMemberId ? "refund" : input.activityId ? "activity-costs" : input.kittyCategory!),
        amount: input.amount,
      },
    ]);

    let feeTransactionId: number | null = null;
    if (input.fee) {
      const f = await txs.insertTransaction(tx, {
      source: input.entrySource ?? "manual",
        accountId: account.id,
        mpesaReceipt: receipt,
        wallet: "mpesa",
        occurredAt: input.occurredAt,
        direction: "out",
        amount: input.fee,
        counterpartyName: "SAFARICOM",
        type: "fee",
        channel: input.channel,
        parentTransactionId: t.id,
        status: "sorted",
        sortedAt: now,
        note: receipt ? `M-PESA charge for ${receipt}` : "M-PESA charge",
      });
      await txs.insertAllocations(tx, [{ transactionId: f.id, activityId: input.activityId ?? null, categoryId: cat("fees"), amount: input.fee }]);
      feeTransactionId = f.id;
    }
    return { transactionId: t.id, feeTransactionId };
  });
}

/** Phones are masked like M-PESA statements; till and paybill numbers are public, kept as typed. */
function maskNumber(raw: string) {
  return maskPhone(raw) || raw.replace(/\D/g, "");
}

/**
 * Deposit recorded cash into the group wallet: money leaves cash on hand and arrives on the
 * wallet. A transfer, never income (the income was counted when the cash was recorded).
 * Returns the difference between the cash entries covered and the amount deposited.
 */
export async function recordCashDeposit(
  db: Db,
  input: { occurredAt: Date; receipt?: string | null; amount: number; cashTransactionIds: number[]; note?: string | null; entrySource?: EntrySource; balanceAfter?: number | null },
  now = new Date(),
) {
  requireAmount(input.amount);
  requireNotFuture(input.occurredAt, now);
  const receipt = requireReceipt(input.receipt);
  const ids = [...new Set(input.cashTransactionIds)];
  if (!ids.length) throw new ServiceError("Pick the cash entries this deposit covers.", "cashTransactionIds");

  return db.transaction(async (raw) => {
    const tx = raw as Db;
    const [walletAccount, cashAccount, cats] = await Promise.all([accountBySlug(tx, "wallet"), accountBySlug(tx, "cash"), categoryMap(tx)]);
    const entries = await txs.transactionsByIds(tx, ids, { lock: true });
    if (entries.length !== ids.length) throw new ServiceError("One of the cash entries no longer exists.");
    if (entries.some((e) => e.accountId !== cashAccount.id || e.direction !== "in" || e.type !== "payment_in"))
      throw new ServiceError("Only cash received can be deposited.");
    const done = await txs.alreadyDeposited(tx, ids);
    if (done.length) throw new ServiceError("Some of these cash entries were already deposited.");
    const dupe = await txs.findDuplicate(tx, receipt, "cash_deposit", input.amount, "in");
    if (dupe) throw alreadyRecorded(receipt, dupe);
    const categoryId = cats.get("cash-deposit")!.id;

    const out = await txs.insertTransaction(tx, {
      source: input.entrySource ?? "manual",
      accountId: cashAccount.id,
      wallet: "cash",
      occurredAt: input.occurredAt,
      direction: "out",
      amount: input.amount,
      counterpartyName: "GROUP WALLET",
      type: "cash_deposit",
      channel: "cash",
      status: "sorted",
      sortedAt: now,
      note: "Cash deposited to the group wallet",
    });
    const into = await txs.insertTransaction(tx, {
      source: input.entrySource ?? "manual",
      balanceAfter: input.balanceAfter ?? null,
      accountId: walletAccount.id,
      mpesaReceipt: receipt,
      wallet: "mpesa",
      occurredAt: input.occurredAt,
      direction: "in",
      amount: input.amount,
      counterpartyName: "CASH DEPOSIT",
      type: "cash_deposit",
      parentTransactionId: out.id,
      status: "sorted",
      sortedAt: now,
      note: input.note?.trim() || null,
    });
    await txs.insertAllocations(tx, [
      { transactionId: out.id, categoryId, amount: input.amount },
      { transactionId: into.id, categoryId, amount: input.amount },
    ]);
    await txs.linkCashDeposit(tx, into.id, ids);

    const recorded = entries.reduce((s, e) => s + e.amount, 0);
    return { depositTransactionId: into.id, recorded, deposited: input.amount, difference: recorded - input.amount };
  });
}
