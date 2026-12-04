"use server";

// Manual entry (requirements §10.1). Each action re-checks the session and calls the service
// that holds the business rules; the form only collects input.

import { refresh } from "next/cache";
import { getDb } from "@/db";
import { requireUser } from "@/lib/auth/session";
import { recordCashDeposit, recordExpense, type Channel, type KittyExpense } from "@/lib/services/expenses";
import { recordPayment, type PaymentSource } from "@/lib/services/payments";
import { attempt, type Result } from "@/lib/services/result";
import { recordedReceipts } from "@/lib/repositories/transactions";

/** "YYYY-MM-DDTHH:mm" in East Africa Time -> Date. */
const fromEat = (local: string) => new Date(`${local}:00+03:00`);

export type PaymentEntry = {
  source: PaymentSource;
  occurredAt: string;
  receipt: string | null;
  payerName: string;
  phone: string | null;
  amount: number; // cents
  note: string | null;
  /** Church support only: an activity id, or null for the kitty. */
  forActivityId: number | null;
  /** True when the fields were filled from a pasted M-PESA SMS. */
  fromSms?: boolean;
  /** "New M-PESA balance is …" from the SMS (cents). */
  balanceAfter?: number | null;
};

/** M-PESA and cash payments wait in To sort; church support is allocated straight away. */
export async function addPayment(input: PaymentEntry): Promise<Result<{ transactionId: number; sorted: boolean }>> {
  await requireUser();
  const db = await getDb();
  const church = input.source === "bank";
  const result = await attempt("addPayment", async () => {
    const r = await recordPayment(db, {
      source: input.source,
      occurredAt: fromEat(input.occurredAt),
      receipt: input.receipt,
      payerName: input.payerName,
      phone: input.phone,
      amount: input.amount,
      note: input.note,
      entrySource: input.fromSms ? "sms_paste" : "manual",
      balanceAfter: input.balanceAfter ?? null,
      lines: church
        ? [input.forActivityId ? { activityId: input.forActivityId, amount: input.amount } : { kittyCategory: "church-support", amount: input.amount }]
        : undefined,
    });
    return { transactionId: r.transactionId, sorted: church };
  });
  if (result.ok) refresh();
  return result;
}

export type ExpenseEntry = {
  channel: Channel;
  occurredAt: string;
  receipt: string | null;
  payeeName: string;
  payeeNumber: string | null;
  amount: number;
  fee: number | null;
  note: string | null;
  /** For an activity (with an optional budget line), or a kitty category. */
  activityId: number | null;
  serviceId: number | null;
  kittyCategory: KittyExpense | null;
  fromSms?: boolean;
  balanceAfter?: number | null;
};

export async function addExpense(input: ExpenseEntry): Promise<Result<{ transactionId: number }>> {
  await requireUser();
  const db = await getDb();
  const base = {
    channel: input.channel,
    occurredAt: fromEat(input.occurredAt),
    receipt: input.receipt,
    payeeName: input.payeeName,
    payeeNumber: input.payeeNumber,
    amount: input.amount,
    fee: input.fee,
    note: input.note,
    entrySource: input.fromSms ? ("sms_paste" as const) : ("manual" as const),
    balanceAfter: input.balanceAfter ?? null,
  };
  const result = await attempt("addExpense", async () => {
    const r = input.activityId
      ? await recordExpense(db, { ...base, activityId: input.activityId, serviceId: input.serviceId })
      : await recordExpense(db, { ...base, kittyCategory: input.kittyCategory as KittyExpense });
    return { transactionId: r.transactionId };
  });
  if (result.ok) refresh();
  return result;
}

export type DepositEntry = {
  occurredAt: string;
  receipt: string | null;
  amount: number; // cents
  cashTransactionIds: number[];
  note: string | null;
  fromSms?: boolean;
  balanceAfter?: number | null;
};

/** Cash taken to the group line: a transfer from cash on hand to the wallet, never income. */
export async function addCashDeposit(input: DepositEntry): Promise<Result<{ depositTransactionId: number; difference: number }>> {
  await requireUser();
  const db = await getDb();
  const result = await attempt("addCashDeposit", async () => {
    const r = await recordCashDeposit(db, {
      occurredAt: fromEat(input.occurredAt),
      receipt: input.receipt,
      amount: input.amount,
      cashTransactionIds: input.cashTransactionIds,
      note: input.note,
      entrySource: input.fromSms ? "sms_paste" : "manual",
      balanceAfter: input.balanceAfter ?? null,
    });
    return { depositTransactionId: r.depositTransactionId, difference: r.difference };
  });
  if (result.ok) refresh();
  return result;
}

/** Of the receipts in a paste, those already in Hazina, so the review list can say so up front. */
export async function checkReceipts(receipts: string[]): Promise<string[]> {
  await requireUser();
  const clean = [...new Set(receipts.map((r) => r.trim().toUpperCase()).filter((r) => /^[A-Z0-9]{10}$/.test(r)))].slice(0, 50);
  return recordedReceipts(await getDb(), clean);
}
