// Money in (requirements §3).
//
// Who sent it and who it covers are separate: a parent's M-PESA name is the payer, and the
// payment is shared across the member(s) it covers (payment_members). Without a third party,
// the payer is the member. People pay the full amount: an event or registration payment must
// be exactly the fee × the number of members covered. Collections are a guide: give more.

import { and, eq, inArray } from "drizzle-orm";
import type { Db } from "@/db/client";
import { cashDeposits, events, paymentMembers, paymentsIn, paymentsOut, people } from "@/db/schema";
import { eatToday, formatKsh, formatWhen } from "@/lib/format";
import { splitEvenly } from "@/lib/money/split";
import { MEMBER_PURPOSES, type MoneyInValues } from "@/lib/validation/schemas";
import { requireNotFuture, ServiceError } from "./errors";
import { requireOpenEvent } from "./events";
import { createPerson, tidyName } from "./people";

export type MoneyIn = Omit<MoneyInValues, "paidAt" | "eventId"> & { paidAt: Date; eventId?: number | null };

/** An M-PESA reference is one transaction: refuse it if it's already recorded anywhere. */
export async function requireNewRef(db: Db, ref: string, field = "mpesaRef") {
  const [a] = await db.select({ at: paymentsIn.paidAt, who: paymentsIn.payerName }).from(paymentsIn).where(eq(paymentsIn.mpesaRef, ref));
  const [b] = a ? [] : await db.select({ at: paymentsOut.paidAt, who: paymentsOut.recipientName }).from(paymentsOut).where(eq(paymentsOut.mpesaRef, ref));
  const [c] = a || b ? [] : await db.select({ at: cashDeposits.depositedAt }).from(cashDeposits).where(eq(cashDeposits.mpesaRef, ref));
  const found = a ?? b ?? (c ? { ...c, who: "a cash deposit" } : null);
  if (found) throw new ServiceError(`${ref} is already recorded (${found.who}, ${formatWhen(found.at)}).`, field);
}

const PURPOSE_EVENT_TYPE = { registration: "registration", event: "event", collection: "collection" } as const;

export async function recordMoneyIn(db: Db, input: MoneyIn, now = new Date()) {
  requireNotFuture(input.paidAt, now);
  return db.transaction(async (raw) => {
    const tx = raw as Db;
    const ref = input.method === "mpesa" ? input.mpesaRef : null;
    if (ref) await requireNewRef(tx, ref);

    // What it's for.
    let event: typeof events.$inferSelect | null = null;
    if (input.purpose !== "donation" && input.eventId) {
      event = await requireOpenEvent(tx, input.eventId);
      const want = input.purpose === "church" ? null : PURPOSE_EVENT_TYPE[input.purpose];
      if (want && event.type !== want) throw new ServiceError(`${event.name} isn't a ${input.purpose === "event" ? "event" : input.purpose}.`, "eventId");
      if (input.purpose === "church" && event.type === "registration") throw new ServiceError("Church support goes to an event or a collection.", "eventId");
    }
    if (!event && input.purpose !== "donation" && input.purpose !== "church") throw new ServiceError("Choose what it's for.", "eventId");

    // Who it covers.
    const memberPayment = MEMBER_PURPOSES.includes(input.purpose);
    const existing = input.memberIds.length ? await tx.select().from(people).where(inArray(people.id, input.memberIds)) : [];
    if (existing.length !== new Set(input.memberIds).size) throw new ServiceError("One of the members no longer exists.", "memberIds");
    const covered = [...existing];
    const role = memberPayment && input.purpose !== "collection" ? "member" : input.newRole;
    for (const name of input.newMembers) covered.push(await createPerson(tx, { fullName: name, role }));
    if (memberPayment && !covered.length) throw new ServiceError("Pick the member(s) this payment covers.", "memberIds");
    if (memberPayment && !input.thirdParty && covered.length !== 1) throw new ServiceError("Confirm the member who paid.", "memberIds");
    if (input.purpose === "church" && covered.length) throw new ServiceError("Church support isn't for particular members.", "memberIds");

    if (event && (input.purpose === "registration" || input.purpose === "event")) {
      const notMembers = covered.filter((p) => p.role !== "member");
      if (notMembers.length) throw new ServiceError(`${notMembers[0]!.fullName} is a ${notMembers[0]!.role}; patrons and matrons pay their own way for events.`, "memberIds");
      // Full payments only (§3).
      const expected = event.amountPerPerson * covered.length;
      if (event.amountPerPerson > 0 && input.amount !== expected) {
        const each = formatKsh(event.amountPerPerson, { decimals: false });
        const what = covered.length === 1 ? each : `${covered.length} × ${each} = ${formatKsh(expected, { decimals: false })}`;
        throw new ServiceError(
          input.amount < expected
            ? `${formatKsh(input.amount, { decimals: false })} is less than ${what}. Part payments aren't supported yet.`
            : `${formatKsh(input.amount, { decimals: false })} is more than ${what}. Check the amount or the members.`,
          "amount",
        );
      }
      // Each member pays once.
      const already = await tx
        .select({ personId: paymentMembers.personId })
        .from(paymentMembers)
        .innerJoin(paymentsIn, eq(paymentsIn.id, paymentMembers.paymentId))
        .where(and(eq(paymentsIn.eventId, event.id), inArray(paymentMembers.personId, covered.map((p) => p.id))));
      if (already.length) {
        const who = covered.find((p) => p.id === already[0]!.personId)!;
        throw new ServiceError(`${who.fullName} has already paid for ${event.name}.`, "memberIds");
      }
    }

    const [payment] = await tx
      .insert(paymentsIn)
      .values({
        method: input.method,
        mpesaRef: ref,
        payerName: tidyName(input.payerName),
        phoneMasked: input.phoneMasked || null,
        amount: input.amount,
        paidAt: input.paidAt,
        thirdParty: input.thirdParty,
        purpose: input.purpose,
        eventId: event?.id ?? null,
        note: input.note || null,
      })
      .returning();
    const shares = splitEvenly(input.amount, covered.length);
    if (covered.length)
      await tx.insert(paymentMembers).values(covered.map((p, i) => ({ paymentId: payment!.id, personId: p.id, amount: shares[i]! })));

    // Paying registration makes someone a member for that year (§5).
    if (input.purpose === "registration") {
      const day = eatToday(input.paidAt);
      for (const p of covered) if (!p.memberSince) await tx.update(people).set({ memberSince: day }).where(eq(people.id, p.id));
    }
    return { id: payment!.id, covered: covered.map((p) => p.fullName), event: event?.name ?? null };
  });
}

/** Remove an entry recorded by mistake. */
export async function deleteMoneyIn(db: Db, id: number) {
  const [p] = await db.select().from(paymentsIn).where(eq(paymentsIn.id, id));
  if (!p) throw new ServiceError("That entry no longer exists.");
  if (p.depositId) throw new ServiceError("This cash has been deposited, so it can't be removed.");
  if (p.eventId) await requireOpenEvent(db, p.eventId);
  await db.delete(paymentsIn).where(eq(paymentsIn.id, id));
}
