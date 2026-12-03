// Members, payers and payees. Drizzle queries only: no business rules here.

import { and, eq, inArray, sql } from "drizzle-orm";
import type { Db } from "@/db/client";
import { members, payees, payerMembers, payers } from "@/db/schema";

type Relationship = (typeof payerMembers.$inferInsert)["relationship"];
type PayerType = (typeof payers.$inferInsert)["type"];
type Channel = (typeof payees.$inferInsert)["channel"];

// ---- Members

export async function insertMember(db: Db, values: { fullName: string; phone?: string | null; payerId?: number | null }) {
  const [row] = await db.insert(members).values(values).returning();
  return row!;
}

export async function memberByExactName(db: Db, normalizedName: string) {
  const [row] = await db.select().from(members).where(sql`upper(${members.fullName}) = ${normalizedName}`);
  return row ?? null;
}

export async function membersByIds(db: Db, ids: number[]) {
  if (!ids.length) return [];
  return db.select().from(members).where(inArray(members.id, ids));
}

export async function setMemberPayer(db: Db, memberId: number, payerId: number) {
  await db.update(members).set({ payerId }).where(eq(members.id, memberId));
}

// ---- Payers

export async function payerById(db: Db, id: number) {
  const [row] = await db.select().from(payers).where(eq(payers.id, id));
  return row ?? null;
}

export async function payerByIdentity(db: Db, normalizedName: string, phoneMasked: string) {
  const [row] = await db
    .select()
    .from(payers)
    .where(and(eq(payers.normalizedName, normalizedName), eq(payers.phoneMasked, phoneMasked)));
  return row ?? null;
}

export async function insertPayer(db: Db, values: { displayName: string; normalizedName: string; phoneMasked: string; type?: PayerType }) {
  await db.insert(payers).values(values).onConflictDoNothing();
  return (await payerByIdentity(db, values.normalizedName, values.phoneMasked))!;
}

export async function addPayerVariant(db: Db, payerId: number, variant: string) {
  await db
    .update(payers)
    .set({ nameVariants: sql`array_append(${payers.nameVariants}, ${variant})` })
    .where(and(eq(payers.id, payerId), sql`NOT (${variant} = ANY(${payers.nameVariants}))`));
}

export async function setPayerPhone(db: Db, payerId: number, phoneMasked: string) {
  await db.update(payers).set({ phoneMasked }).where(eq(payers.id, payerId));
}

export async function setPayerType(db: Db, payerId: number, type: PayerType) {
  await db.update(payers).set({ type }).where(eq(payers.id, payerId));
}

/** Create or strengthen a payer -> member link. A relationship already recorded is kept. */
export async function strengthenLink(db: Db, payerId: number, memberId: number, relationship: Relationship, at: Date) {
  await db
    .insert(payerMembers)
    .values({ payerId, memberId, relationship, timesConfirmed: 1, lastConfirmedAt: at })
    .onConflictDoUpdate({
      target: [payerMembers.payerId, payerMembers.memberId],
      set: {
        timesConfirmed: sql`${payerMembers.timesConfirmed} + 1`,
        lastConfirmedAt: at,
        relationship: sql`COALESCE(${payerMembers.relationship}, excluded.relationship)`,
      },
    });
}

/** Record a link without counting it as a confirmed payment (e.g. a guardian added with their members). */
export async function ensureLink(db: Db, payerId: number, memberId: number, relationship: Relationship) {
  await db.insert(payerMembers).values({ payerId, memberId, relationship, timesConfirmed: 0 }).onConflictDoNothing();
}

export async function weakenLinks(db: Db, payerId: number, memberIds: number[]) {
  if (!memberIds.length) return;
  const where = and(eq(payerMembers.payerId, payerId), inArray(payerMembers.memberId, memberIds));
  await db.update(payerMembers).set({ timesConfirmed: sql`${payerMembers.timesConfirmed} - 1` }).where(where);
  // A link learnt only from sorting disappears with its last confirmation; one the treasurer
  // set up (with a relationship) stays.
  await db.delete(payerMembers).where(and(where, sql`${payerMembers.timesConfirmed} <= 0 AND ${payerMembers.relationship} IS NULL`));
}

export async function linksOfPayer(db: Db, payerId: number) {
  return db.select().from(payerMembers).where(eq(payerMembers.payerId, payerId));
}

// ---- Payees

export async function findOrInsertPayee(db: Db, values: { displayName: string; normalizedName: string; channel: Channel; numberMasked: string }) {
  await db.insert(payees).values(values).onConflictDoNothing();
  const [row] = await db
    .select()
    .from(payees)
    .where(and(eq(payees.normalizedName, values.normalizedName), eq(payees.channel, values.channel), eq(payees.numberMasked, values.numberMasked)));
  return row!;
}

export async function setPayeeService(db: Db, payeeId: number, service: string) {
  await db.update(payees).set({ defaultService: service }).where(eq(payees.id, payeeId));
}
