"use server";

// Members and payer links (requirements §3, §4.3). Each action re-checks the session and calls
// the people service, which holds the rules.

import { refresh } from "next/cache";
import { getDb } from "@/db";
import { requireUser } from "@/lib/auth/session";
import { addPayerFor, createMember } from "@/lib/services/people";
import { attempt, type Result } from "@/lib/services/result";

export type MemberEntry = {
  fullName: string;
  phone: string | null;
  /** The member's own M-PESA name, when they pay for themselves. */
  paysForSelf: { name: string; phone: string | null } | null;
};

export async function addMember(input: MemberEntry): Promise<Result<{ memberId: number }>> {
  await requireUser();
  const db = await getDb();
  const result = await attempt("addMember", async () => {
    const m = await createMember(db, { fullName: input.fullName, phone: input.phone, paysForSelf: input.paysForSelf ?? undefined });
    return { memberId: m.id };
  });
  if (result.ok) refresh();
  return result;
}

export type PayerEntry = {
  name: string;
  phone: string | null;
  relationship: "parent" | "guardian" | "sibling" | "other";
  memberIds: number[];
};

/** A parent, guardian or relative and the members they pay for. Same name + phone = same payer. */
export async function addPayer(input: PayerEntry): Promise<Result<{ payerId: number }>> {
  await requireUser();
  const db = await getDb();
  const result = await attempt("addPayer", async () => {
    const payer = await addPayerFor(db, input);
    return { payerId: payer.id };
  });
  if (result.ok) refresh();
  return result;
}
