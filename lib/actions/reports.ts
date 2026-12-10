"use server";

import { recordBalanceCheck } from "@/lib/services/balance";
import { balanceCheckSchema, type BalanceCheckForm } from "@/lib/validation/schemas";
import { runAction } from "./run";

export async function recordBalanceCheckAction(input: BalanceCheckForm) {
  return runAction(balanceCheckSchema, input, async (db, v) => {
    const row = await recordBalanceCheck(db, v);
    return { difference: row.difference };
  });
}

