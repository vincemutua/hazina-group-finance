// Money in (requirements §4.2–4.4, §10.1): record a payment, allocate it (sort), undo.
//
// One payment can have many allocations (amount -> member -> activity, or the kitty). They must
// add up to the payment. Activity payments are for a member, take their category from the
// activity (registration or activity payment) and are flagged Late after the deadline.
// Church bank transfers are church support: funding for an activity, or the kitty.
// On confirming, Hazina learns: the payer is recognised or recorded, new spellings of their
// name are remembered, and each payer -> member link gets stronger.

import type { Db } from "@/db/client";
import * as acts from "@/lib/repositories/activities";
import * as people from "@/lib/repositories/people";
import { accountBySlug, categoryMap } from "@/lib/repositories/reference";
import * as txs from "@/lib/repositories/transactions";
import { eatDate } from "@/lib/data/time";
import { compareNames, maskPhone, normalizeName, titleCase } from "@/lib/names";
import { refreshPayerType } from "./people";
import { alreadyRecorded, requireAmount, requireNotFuture, requireReceipt, ServiceError, type EntrySource } from "./result";

export type PaymentSource = "mpesa" | "cash" | "bank";

/** Income categories for money with no activity (it goes to the kitty). */
export const KITTY_INCOME = ["donation", "church-support", "other-income"] as const;
export type KittyIncome = (typeof KITTY_INCOME)[number];

export type PaymentLine = {
  /** An existing member, or a new one to create by name (activity payments need one). */
  memberId?: number | null;
  newMemberName?: string | null;
  /** For an activity (or registration); null = the kitty. */
  activityId?: number | null;
  /** Kitty lines only: what kind of income it is. */
  kittyCategory?: KittyIncome | null;
  amount: number;
};

export type RecordPaymentInput = {
  source: PaymentSource;
  occurredAt: Date;
  receipt?: string | null;
  payerName: string;
  phone?: string | null;
  amount: number;
  note?: string | null;
  /** A payer already known (e.g. picked by the treasurer); otherwise recognised from the name. */
  payerId?: number | null;
  /** Allocate now. Without lines an M-PESA or cash payment waits in To sort. */
  lines?: PaymentLine[];
  /** How it was entered: typed (default), pasted SMS, or a spreadsheet backfill. */
  entrySource?: EntrySource;
  /** "New M-PESA balance is …" from the pasted SMS, kept for the balance check. */
  balanceAfter?: number | null;
};

const SAME_NAME = 0.75;

export async function recordPayment(db: Db, input: RecordPaymentInput, now = new Date()) {
  requireAmount(input.amount);
  requireNotFuture(input.occurredAt, now);
  const name = input.payerName.trim().replace(/\s+/g, " ");
  if (name.length < 2) throw new ServiceError(input.source === "bank" ? "Enter who sent it (e.g. the church)." : "Enter who paid.", "payerName");
  const receipt = input.source === "cash" ? null : requireReceipt(input.receipt);
  const type = input.source === "bank" ? "church_support" : "payment_in";
  if (input.source === "bank" && !input.lines?.length) throw new ServiceError("Say what the church support is for: an activity or the kitty.", "lines");

  return db.transaction(async (raw) => {
    const tx = raw as Db;
    const account = await accountBySlug(tx, input.source === "cash" ? "cash" : "wallet");
    if (receipt) {
      const dupe = await txs.findDuplicate(tx, receipt, type, input.amount, "in");
      if (dupe) throw alreadyRecorded(receipt, dupe);
    }
    const t = await txs.insertTransaction(tx, {
      source: input.entrySource ?? "manual",
      balanceAfter: input.source === "cash" ? null : (input.balanceAfter ?? null),
      accountId: account.id,
      mpesaReceipt: receipt,
      wallet: input.source === "cash" ? "cash" : "mpesa",
      occurredAt: input.occurredAt,
      direction: "in",
      amount: input.amount,
      counterpartyName: name.toUpperCase(),
      counterpartyPhoneMasked: input.phone ? maskPhone(input.phone) || null : null,
      type,
      status: "unsorted",
      note: input.note?.trim() || null,
    });
    if (input.lines?.length) await allocate(tx, t.id, input.payerId ?? null, input.lines, now);
    return { transactionId: t.id };
  });
}

/** Sort a waiting payment (the To sort inbox). */
export async function allocatePayment(db: Db, input: { transactionId: number; payerId: number | null; lines: PaymentLine[] }, now = new Date()) {
  return db.transaction(async (raw) => {
    await allocate(raw as Db, input.transactionId, input.payerId, input.lines, now);
    return { transactionId: input.transactionId };
  });
}

async function allocate(tx: Db, transactionId: number, payerId: number | null, lines: PaymentLine[], now: Date) {
  if (!lines.length || lines.length > 20) throw new ServiceError("Add between 1 and 20 lines.");
  const t = await txs.transactionById(tx, transactionId, { lock: true });
  if (!t || t.direction !== "in" || (t.type !== "payment_in" && t.type !== "church_support")) throw new ServiceError("This isn't a payment that can be sorted.");
  if (t.status !== "unsorted") throw new ServiceError("This payment has already been sorted.");
  const church = t.type === "church_support";

  for (const l of lines) requireAmount(l.amount, "amount", "Every line's amount");
  const total = lines.reduce((s, l) => s + l.amount, 0);
  if (total !== t.amount) throw new ServiceError("The amounts must add up to the payment exactly.");

  // ---- What each line is for.
  const activityIds = [...new Set(lines.flatMap((l) => (l.activityId ? [l.activityId] : [])))];
  const found = await acts.activitiesByIds(tx, activityIds);
  if (found.length !== activityIds.length) throw new ServiceError("One of the activities no longer exists.");
  const activity = new Map(found.map((a) => [a.id, a]));
  const cats = await categoryMap(tx);
  const day = eatDate(t.occurredAt);

  for (const l of lines) {
    const hasMember = Boolean(l.memberId || l.newMemberName?.trim());
    if (l.memberId && l.newMemberName) throw new ServiceError("A line can't have both an existing and a new member.");
    if (l.activityId) {
      const a = activity.get(l.activityId)!;
      if (a.status === "closed") throw new ServiceError(`${a.name} is closed. Reopen it to record payments for it.`);
      if (l.kittyCategory) throw new ServiceError("A line is either for an activity or for the kitty.");
      if (church && hasMember) throw new ServiceError("Church support isn't for a member.");
      if (!church && !hasMember) throw new ServiceError(`Pick the member each ${a.name} payment is for.`);
    } else {
      if (!l.kittyCategory || !KITTY_INCOME.includes(l.kittyCategory)) throw new ServiceError("Pick what the money is for: an activity, or the kitty.");
      if (church && l.kittyCategory !== "church-support") throw new ServiceError("Church support to the kitty is recorded as church support.");
      if (!church && l.kittyCategory === "church-support") throw new ServiceError("Only a church bank transfer is church support.");
    }
  }
  const categoryFor = (l: PaymentLine) => {
    const slug = l.activityId
      ? church
        ? "church-support"
        : activity.get(l.activityId)!.kind === "registration"
          ? "registration"
          : "activity"
      : l.kittyCategory!;
    const c = cats.get(slug);
    if (!c) throw new ServiceError(`The "${slug}" category is missing.`);
    return c.id;
  };

  // ---- Payer: recognise, learn, or record (not for church support).
  const senderName = (t.counterpartyName ?? "").trim();
  const normalized = normalizeName(senderName);
  let resolvedPayerId: number | null = null;
  if (!church && payerId) {
    const payer = await people.payerById(tx, payerId);
    if (!payer) throw new ServiceError("That payer no longer exists.");
    resolvedPayerId = payer.id;
    if (normalized && normalized !== payer.normalizedName) await people.addPayerVariant(tx, payer.id, normalized);
    if (!payer.phoneMasked && t.counterpartyPhoneMasked && !(await people.payerByIdentity(tx, payer.normalizedName, t.counterpartyPhoneMasked)))
      await people.setPayerPhone(tx, payer.id, t.counterpartyPhoneMasked);
  } else if (!church && normalized) {
    const payer = await people.insertPayer(tx, { displayName: senderName, normalizedName: normalized, phoneMasked: t.counterpartyPhoneMasked ?? "" });
    resolvedPayerId = payer.id;
  }

  // ---- Members: new names are created once (an exact existing name is reused).
  const created = new Map<string, number>();
  const memberIdFor = async (l: PaymentLine) => {
    if (l.memberId) return l.memberId;
    if (!l.newMemberName?.trim()) return null;
    const fullName = titleCase(l.newMemberName.trim().replace(/\s+/g, " "));
    if (fullName.length < 2) throw new ServiceError("A new member needs a name.");
    const key = normalizeName(fullName);
    if (!created.has(key)) {
      const existing = await people.memberByExactName(tx, key);
      created.set(key, existing?.id ?? (await people.insertMember(tx, { fullName })).id);
    }
    return created.get(key)!;
  };

  const rows = [];
  for (const l of lines) {
    const a = l.activityId ? activity.get(l.activityId)! : null;
    rows.push({
      transactionId,
      memberId: await memberIdFor(l),
      activityId: l.activityId ?? null,
      categoryId: categoryFor(l),
      amount: l.amount,
      isLate: a ? day > a.deadline : false,
    });
  }
  const knownIds = rows.flatMap((r) => (r.memberId ? [r.memberId] : []));
  if (knownIds.length && (await people.membersByIds(tx, [...new Set(knownIds)])).length !== new Set(knownIds).size)
    throw new ServiceError("One of the members no longer exists.");
  await txs.insertAllocations(tx, rows);

  // ---- Everyone who paid for an activity is one of its participants.
  for (const a of activity.values()) {
    const ids = rows.filter((r) => r.activityId === a.id && r.memberId).map((r) => r.memberId!);
    await acts.upsertParticipants(tx, a.id, [...new Set(ids)], "confirmed", true);
  }

  // ---- Learn: strengthen payer -> member links.
  const memberIds = [...new Set(knownIds.concat([...created.values()]))];
  if (resolvedPayerId && memberIds.length) {
    const named = await people.membersByIds(tx, memberIds);
    for (const m of named) {
      const self = compareNames(senderName, m.fullName);
      await people.strengthenLink(tx, resolvedPayerId, m.id, self.covers && self.score >= SAME_NAME ? "self" : null, now);
    }
    await refreshPayerType(tx, resolvedPayerId);
  }

  await txs.updateTransaction(tx, transactionId, { status: "sorted", payerId: resolvedPayerId, sortedAt: now });
}

/** Undo a sort: the payment goes back to To sort, its allocations are removed and links weakened. */
export async function unallocatePayment(db: Db, transactionId: number) {
  return db.transaction(async (raw) => {
    const tx = raw as Db;
    const t = await txs.transactionById(tx, transactionId, { lock: true });
    if (!t || t.direction !== "in" || t.status !== "sorted") throw new ServiceError("This payment isn't sorted.");
    if (t.type !== "payment_in") throw new ServiceError("Only member payments go back to To sort.");
    // A closed activity's result is fixed in the kitty; taking money out of it would break that.
    const activityIds = [...new Set((await txs.allocationsOf(tx, transactionId)).flatMap((a) => (a.activityId ? [a.activityId] : [])))];
    const closed = (await acts.activitiesByIds(tx, activityIds)).find((a) => a.status === "closed");
    if (closed) throw new ServiceError(`Part of this payment is for ${closed.name}, which is closed. Reopen it first.`);
    const gone = await txs.deleteAllocations(tx, transactionId);
    const memberIds = [...new Set(gone.flatMap((g) => (g.memberId ? [g.memberId] : [])))];
    if (t.payerId && memberIds.length) await people.weakenLinks(tx, t.payerId, memberIds);
    await txs.updateTransaction(tx, transactionId, { status: "unsorted", payerId: null, sortedAt: null });
    return { transactionId };
  });
}
