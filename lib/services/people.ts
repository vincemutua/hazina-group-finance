// Members and payers (requirements §3, §4.3). Business rules only; queries live in
// lib/repositories/people.ts.
//
// A payer is a member paying for themselves, a guardian or third party paying for members,
// or both (an older youth paying for themselves and a sibling).

import type { Db } from "@/db/client";
import * as people from "@/lib/repositories/people";
import { maskPhone, normalizeName, titleCase } from "@/lib/names";
import { ServiceError } from "./result";

type Relationship = "self" | "parent" | "guardian" | "sibling" | "other";

/** Find the payer with this M-PESA name and masked phone, or record a new one. */
export async function registerPayer(db: Db, input: { name: string; phone?: string | null }) {
  const displayName = input.name.trim().replace(/\s+/g, " ").toUpperCase();
  const normalizedName = normalizeName(displayName);
  if (normalizedName.length < 2) throw new ServiceError("Enter the payer's name.", "payerName");
  const phoneMasked = input.phone ? maskPhone(input.phone) : "";
  return people.insertPayer(db, { displayName, normalizedName, phoneMasked });
}

/** member / guardian / both, worked out from who the payer is linked to. */
export async function refreshPayerType(db: Db, payerId: number) {
  const links = await people.linksOfPayer(db, payerId);
  if (!links.length) return;
  const self = links.some((l) => l.relationship === "self");
  const others = links.some((l) => l.relationship !== "self");
  await people.setPayerType(db, payerId, self && others ? "both" : self ? "member" : "guardian");
}

/**
 * Add a member. With `paysForSelf`, the member's own M-PESA identity is recorded as a payer
 * linked to them, so their payments are recognised.
 */
export async function createMember(
  db: Db,
  input: { fullName: string; phone?: string | null; paysForSelf?: { name: string; phone?: string | null } },
) {
  const fullName = titleCase(input.fullName.trim().replace(/\s+/g, " "));
  if (fullName.length < 2) throw new ServiceError("Enter the member's name.", "fullName");
  return db.transaction(async (tx) => {
    const member = await people.insertMember(tx as Db, { fullName, phone: input.phone ? maskPhone(input.phone) : null });
    if (input.paysForSelf) {
      const payer = await registerPayer(tx as Db, input.paysForSelf);
      await people.setMemberPayer(tx as Db, member.id, payer.id);
      await people.ensureLink(tx as Db, payer.id, member.id, "self");
      await refreshPayerType(tx as Db, payer.id);
      return { ...member, payerId: payer.id };
    }
    return member;
  });
}

/**
 * Record a parent, guardian or relative and the members they pay for, in one go: nothing is
 * saved unless both the payer and the links are valid.
 */
export async function addPayerFor(
  db: Db,
  input: { name: string; phone?: string | null; relationship: Exclude<Relationship, "self">; memberIds: number[] },
) {
  if (!input.memberIds.length) throw new ServiceError("Pick at least one member.", "memberIds");
  return db.transaction(async (tx) => {
    const payer = await registerPayer(tx as Db, input);
    await linkPayer(tx as Db, payer.id, input.memberIds, input.relationship);
    return payer;
  });
}

/** Link a payer (e.g. a parent) to the members they pay for. */
export async function linkPayer(db: Db, payerId: number, memberIds: number[], relationship: Exclude<Relationship, "self">) {
  if (!memberIds.length) throw new ServiceError("Pick at least one member.", "memberIds");
  await db.transaction(async (tx) => {
    const found = await people.membersByIds(tx as Db, memberIds);
    if (found.length !== new Set(memberIds).size) throw new ServiceError("One of the members no longer exists.");
    for (const id of memberIds) await people.ensureLink(tx as Db, payerId, id, relationship);
    await refreshPayerType(tx as Db, payerId);
  });
}
