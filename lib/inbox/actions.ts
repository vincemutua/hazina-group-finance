"use server";

// Server actions for the "To sort" inbox. Each one re-checks the session, calls the payment
// service (where the business rules live), then refreshes the page so lists and counts update.

import { refresh } from "next/cache";
import { getDb } from "@/db";
import { requireUser } from "@/lib/auth/session";
import { allocatePayment, unallocatePayment, type PaymentLine } from "@/lib/services/payments";
import { attempt, type Result } from "@/lib/services/result";

export type SortInput = { transactionId: number; payerId: number | null; lines: PaymentLine[] };

export async function sortPayment(input: SortInput): Promise<Result> {
  await requireUser();
  const db = await getDb();
  const result = await attempt("sortPayment", () => allocatePayment(db, input));
  if (result.ok) refresh();
  return result;
}

export async function unsortPayment(transactionId: number): Promise<Result> {
  await requireUser();
  const db = await getDb();
  const result = await attempt("unsortPayment", () => unallocatePayment(db, transactionId));
  if (result.ok) refresh();
  return result;
}
