"use server";

import { refresh } from "next/cache";
import { getDb } from "@/db";
import { requireUser } from "@/lib/auth/session";
import { createEntry, type EntryInput, type EntryResult } from "./core";

/** Record cash, a missed M-PESA payment, or an expense. Re-checks the session first. */
export async function addEntry(input: EntryInput): Promise<EntryResult> {
  await requireUser();
  const result = await createEntry(await getDb(), input);
  if (result.ok) refresh();
  return result;
}
