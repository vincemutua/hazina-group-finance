// Saving a sorted payment, and undoing it. Database logic only: lib/inbox/actions.ts adds the
// signed-in check and the page refresh. Kept separate so it can be tested against a local database.
//
// On confirm the system saves the allocations and *learns*: the payer is created or
// recognised, a new spelling of their name is remembered, and each payer -> member link
// gets stronger (times_confirmed), which is what drives next time's suggestions.

import { and, eq, inArray, sql } from "drizzle-orm";
import { z } from "zod";
import type { Db } from "@/db/client";
import { activities, allocations, categories, members, payerMembers, payers, payments } from "@/db/schema";
import { compareNames, normalizeName, titleCase } from "@/lib/names";

const PER_MEMBER = new Set(["activity", "registration", "contribution"]);

const line = z.object({
  memberId: z.number().int().positive().nullable(),
  newMemberName: z.string().trim().min(2).max(80).nullable(),
  activityId: z.number().int().positive().nullable(),
  category: z.enum(["activity", "registration", "contribution", "donation"]),
  amount: z.number().int().positive(),
});

export const sortInput = z.object({
  paymentId: z.number().int().positive(),
  /** Existing payer, or null to record the sender as a new payer. */
  payerId: z.number().int().positive().nullable(),
  lines: z.array(line).min(1).max(20),
});

export type SortInput = z.infer<typeof sortInput>;
export type ActionResult = { ok: true } | { ok: false; error: string };

/** A reason to refuse that the treasurer should see. */
export class Refusal extends Error {}

function checkLines(lines: SortInput["lines"]) {
  for (const l of lines) {
    if (l.memberId && l.newMemberName) throw new Refusal("A line can't have both an existing and a new member.");
    if (l.category === "activity" && !l.activityId) throw new Refusal("Pick which activity each activity payment is for.");
    if (l.category !== "activity" && l.activityId) throw new Refusal("Only activity payments can have an activity.");
    if (PER_MEMBER.has(l.category) && !l.memberId && !l.newMemberName)
      throw new Refusal("Pick a member for every activity, registration or contribution line.");
  }
}

export async function applySort(db: Db, raw: SortInput): Promise<ActionResult> {
  const parsed = sortInput.safeParse(raw);
  if (!parsed.success) return { ok: false, error: "Something in the form isn't valid. Check the amounts and try again." };
  const { paymentId, payerId, lines } = parsed.data;

  try {
    checkLines(lines);
    await db.transaction(async (tx) => {
      const [payment] = await tx
        .select()
        .from(payments)
        .where(and(eq(payments.id, paymentId), eq(payments.status, "unsorted"), eq(payments.direction, "in")))
        .for("update");
      if (!payment) throw new Refusal("This payment has already been sorted.");

      const total = lines.reduce((s, l) => s + l.amount, 0);
      if (total !== payment.amount) throw new Refusal("The amounts must add up to the payment exactly.");

      const activityIds = [...new Set(lines.flatMap((l) => (l.activityId ? [l.activityId] : [])))];
      if (activityIds.length) {
        const found = await tx.select({ id: activities.id }).from(activities).where(inArray(activities.id, activityIds));
        if (found.length !== activityIds.length) throw new Refusal("One of the activities no longer exists.");
      }
      const cats = await tx.select({ id: categories.id, slug: categories.slug }).from(categories);
      const categoryId = new Map(cats.map((c) => [c.slug, c.id]));

      // ---- Payer: recognise, learn, or create.
      const senderName = (payment.senderName ?? "").trim();
      const normalized = normalizeName(senderName);
      let resolvedPayerId: number | null = null;
      if (payerId) {
        const [payer] = await tx.select().from(payers).where(eq(payers.id, payerId));
        if (!payer) throw new Refusal("That payer no longer exists.");
        resolvedPayerId = payer.id;
        if (normalized && normalized !== payer.normalizedName && !payer.nameVariants.includes(normalized)) {
          await tx
            .update(payers)
            .set({ nameVariants: sql`array_append(${payers.nameVariants}, ${normalized})` })
            .where(eq(payers.id, payer.id));
        }
        if (!payer.phoneMasked && payment.senderPhoneMasked) {
          const [clash] = await tx
            .select({ id: payers.id })
            .from(payers)
            .where(and(eq(payers.normalizedName, payer.normalizedName), eq(payers.phoneMasked, payment.senderPhoneMasked)));
          if (!clash) await tx.update(payers).set({ phoneMasked: payment.senderPhoneMasked }).where(eq(payers.id, payer.id));
        }
      } else if (normalized) {
        const phone = payment.senderPhoneMasked ?? "";
        await tx
          .insert(payers)
          .values({ displayName: senderName, normalizedName: normalized, phoneMasked: phone })
          .onConflictDoNothing();
        const [p] = await tx
          .select({ id: payers.id })
          .from(payers)
          .where(and(eq(payers.normalizedName, normalized), eq(payers.phoneMasked, phone)));
        resolvedPayerId = p.id;
      }

      // ---- Members: new names are created once (an exact existing name is reused).
      const created = new Map<string, number>();
      const memberIdFor = async (l: SortInput["lines"][number]) => {
        if (l.memberId) return l.memberId;
        if (!l.newMemberName) return null;
        const name = titleCase(l.newMemberName);
        const key = normalizeName(name);
        if (created.has(key)) return created.get(key)!;
        const [existing] = await tx
          .select({ id: members.id })
          .from(members)
          .where(sql`upper(${members.fullName}) = ${key}`);
        const id = existing?.id ?? (await tx.insert(members).values({ fullName: name }).returning({ id: members.id }))[0].id;
        created.set(key, id);
        return id;
      };

      const rows = [];
      for (const l of lines) {
        rows.push({
          paymentId,
          memberId: await memberIdFor(l),
          activityId: l.activityId,
          categoryId: categoryId.get(l.category)!,
          amount: l.amount,
        });
      }
      await tx.insert(allocations).values(rows);

      // ---- Learn: strengthen payer -> member links.
      const memberIds = [...new Set(rows.flatMap((r) => (r.memberId ? [r.memberId] : [])))];
      if (resolvedPayerId && memberIds.length) {
        const names = await tx.select({ id: members.id, fullName: members.fullName }).from(members).where(inArray(members.id, memberIds));
        for (const m of names) {
          const self = compareNames(senderName, m.fullName);
          await tx
            .insert(payerMembers)
            .values({
              payerId: resolvedPayerId,
              memberId: m.id,
              relationship: self.covers && self.score >= 0.75 ? "self" : null,
              timesConfirmed: 1,
              lastConfirmedAt: new Date(),
            })
            .onConflictDoUpdate({
              target: [payerMembers.payerId, payerMembers.memberId],
              set: { timesConfirmed: sql`${payerMembers.timesConfirmed} + 1`, lastConfirmedAt: new Date() },
            });
        }
      }

      await tx
        .update(payments)
        .set({ status: "sorted", payerId: resolvedPayerId, sortedAt: new Date() })
        .where(eq(payments.id, paymentId));
    });
  } catch (e) {
    if (e instanceof Refusal) return { ok: false, error: e.message };
    console.error("sortPayment failed", e);
    return { ok: false, error: "Couldn't save. Check your connection and try again." };
  }
  return { ok: true };
}

/** Undo a sort: back to the inbox, allocations removed, links weakened again. */
export async function applyUnsort(db: Db, paymentId: number): Promise<ActionResult> {
  if (!Number.isInteger(paymentId) || paymentId <= 0) return { ok: false, error: "Unknown payment." };
  try {
    await db.transaction(async (tx) => {
      const [payment] = await tx
        .select()
        .from(payments)
        .where(and(eq(payments.id, paymentId), eq(payments.status, "sorted")))
        .for("update");
      if (!payment) throw new Refusal("This payment isn't sorted.");
      const gone = await tx.delete(allocations).where(eq(allocations.paymentId, paymentId)).returning({ memberId: allocations.memberId });
      const memberIds = [...new Set(gone.flatMap((g) => (g.memberId ? [g.memberId] : [])))];
      if (payment.payerId && memberIds.length) {
        const where = and(eq(payerMembers.payerId, payment.payerId), inArray(payerMembers.memberId, memberIds));
        await tx.update(payerMembers).set({ timesConfirmed: sql`${payerMembers.timesConfirmed} - 1` }).where(where);
        await tx.delete(payerMembers).where(and(where, sql`${payerMembers.timesConfirmed} <= 0`));
      }
      await tx.update(payments).set({ status: "unsorted", payerId: null, sortedAt: null }).where(eq(payments.id, paymentId));
    });
  } catch (e) {
    if (e instanceof Refusal) return { ok: false, error: e.message };
    console.error("unsortPayment failed", e);
    return { ok: false, error: "Couldn't undo. Check your connection and try again." };
  }
  return { ok: true };
}
