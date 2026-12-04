"use server";

// Balance check (requirements §10.1c). Each action re-checks the session and calls the service.

import { refresh } from "next/cache";
import { getDb } from "@/db";
import { requireUser } from "@/lib/auth/session";
import { explainBalanceCheck, recordBalanceCheck } from "@/lib/services/balance";
import { attempt, type Result } from "@/lib/services/result";

export type BalanceEntry = {
  account: "wallet" | "cash";
  /** "YYYY-MM-DDTHH:mm", East Africa Time. */
  checkedAt: string;
  actualBalance: number; // cents
  note: string | null;
};

export async function addBalanceCheck(input: BalanceEntry): Promise<Result<{ difference: number; message: string | null }>> {
  await requireUser();
  const db = await getDb();
  const result = await attempt("addBalanceCheck", async () => {
    const r = await recordBalanceCheck(db, {
      account: input.account,
      checkedAt: new Date(`${input.checkedAt}:00+03:00`),
      actualBalance: input.actualBalance,
      note: input.note,
    });
    return { difference: r.difference, message: r.message };
  });
  if (result.ok) refresh();
  return result;
}

export async function explainCheck(id: number, note: string): Promise<Result> {
  await requireUser();
  const db = await getDb();
  const result = await attempt("explainCheck", async () => {
    await explainBalanceCheck(db, id, note);
    return {};
  });
  if (result.ok) refresh();
  return result;
}
