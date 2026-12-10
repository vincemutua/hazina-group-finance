"use server";

import { z } from "zod";
import { fromEat } from "@/lib/format";
import { recordMoneyIn, deleteMoneyIn } from "@/lib/services/money-in";
import { recordMoneyOut, deleteMoneyOut, setBreakdown } from "@/lib/services/money-out";
import { depositCash } from "@/lib/services/cash";
import { setOpeningBalance } from "@/lib/services/settings";
import { breakdownSchema, depositSchema, moneyInSchema, moneyOutSchema, openingBalanceSchema, type BreakdownForm, type MoneyInForm, type MoneyOutForm } from "@/lib/validation/schemas";
import { runAction } from "./run";

export async function recordMoneyInAction(input: MoneyInForm) {
  return runAction(moneyInSchema, input, (db, v) => recordMoneyIn(db, { ...v, paidAt: fromEat(v.paidAt), eventId: v.eventId || null }));
}

export async function recordMoneyOutAction(input: MoneyOutForm) {
  return runAction(moneyOutSchema, input, (db, v) => recordMoneyOut(db, { ...v, paidAt: fromEat(v.paidAt), eventId: v.eventId || null }));
}

export async function setBreakdownAction(paymentOutId: number, input: BreakdownForm) {
  return runAction(breakdownSchema, input, (db, v) => setBreakdown(db, paymentOutId, v.rows));
}

const idSchema = z.object({ id: z.number().int().positive(), direction: z.enum(["in", "out"]) });

export async function deleteEntryAction(input: z.input<typeof idSchema>) {
  return runAction(idSchema, input, async (db, v) => {
    if (v.direction === "in") await deleteMoneyIn(db, v.id);
    else await deleteMoneyOut(db, v.id);
    return { id: v.id };
  });
}

export async function depositCashAction(input: z.input<typeof depositSchema>) {
  return runAction(depositSchema, input, (db, v) => depositCash(db, { paymentIds: v.paymentIds, depositedAt: fromEat(v.depositedAt), mpesaRef: v.mpesaRef || null }));
}

export async function setOpeningBalanceAction(input: z.input<typeof openingBalanceSchema>) {
  return runAction(openingBalanceSchema, input, async (db, v) => {
    await setOpeningBalance(db, v.amount);
    return { amount: v.amount };
  });
}
