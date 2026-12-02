"use server";

// Server actions for the "To sort" inbox. Each one re-checks the session before touching data
// (proxy.ts is only a convenience), then refreshes the page so lists and counts update.

import { refresh } from "next/cache";
import { getDb } from "@/db";
import { requireUser } from "@/lib/auth/session";
import { applySort, applyUnsort, type ActionResult, type SortInput } from "./sort-core";

export async function sortPayment(input: SortInput): Promise<ActionResult> {
  await requireUser();
  const result = await applySort(await getDb(), input);
  if (result.ok) refresh();
  return result;
}

export async function unsortPayment(paymentId: number): Promise<ActionResult> {
  await requireUser();
  const result = await applyUnsort(await getDb(), paymentId);
  if (result.ok) refresh();
  return result;
}
