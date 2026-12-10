// Activities (requirements §4.1, §4.5, §4.6): plan, collect, close.
//
// The fee is the same for every member. It can be suggested from the budget (lib/activities/fee.ts):
//   (budget − church support) ÷ expected headcount, rounded up, where the budget is the sum of
//   the items (per person × headcount, or a fixed total).
// Once collection starts the fee is locked. Closing an activity fixes its result: the surplus
// moves to the kitty, or the shortfall is drawn from it.

import type { Db } from "@/db/client";
import * as repo from "@/lib/repositories/activities";
import { eatDate } from "@/lib/data/time";
import { budgetTotal, lineTotal, suggestFee, type ServiceLine } from "@/lib/activities/fee";
import { requireAmount, ServiceError } from "./result";

export { suggestFee, type ServiceLine };

export type ActivityInput = {
  kind: "registration" | "activity";
  name: string;
  venue?: string | null;
  activityDate: string; // YYYY-MM-DD
  /** Defaults to today. */
  collectionStart?: string | null;
  deadline: string;
  /** Left empty, the fee suggested by the budget is used. */
  feePerMember?: number | null;
  expectedHeadcount?: number | null;
  churchSupportAmount?: number | null;
  services?: ServiceLine[];
};

const ISO = /^\d{4}-\d{2}-\d{2}$/;
const MAX_ITEMS = 40;
const tidy = (v: string | null | undefined) => v?.trim().replace(/\s+/g, " ") || null;

function validate(input: ActivityInput, today: string) {
  const name = input.name.trim().replace(/\s+/g, " ");
  if (name.length < 2 || name.length > 80) throw new ServiceError("Give the activity a name (2 to 80 characters).", "name");
  const collectionStart = input.collectionStart || today;
  for (const [field, v] of [["activityDate", input.activityDate], ["collectionStart", collectionStart], ["deadline", input.deadline]] as const)
    if (!ISO.test(v) || Number.isNaN(Date.parse(v))) throw new ServiceError("That date isn't valid.", field);
  if (input.deadline < collectionStart) throw new ServiceError("The payment deadline is before collection starts.", "deadline");
  if (input.activityDate < collectionStart) throw new ServiceError("The activity date is before collection starts.", "activityDate");

  const services = (input.services ?? []).map((s, position) => ({
    id: s.id ?? null,
    name: tidy(s.name) ?? "",
    basis: s.basis,
    plannedAmount: s.plannedAmount,
    note: tidy(s.note),
    supplier: tidy(s.supplier),
    position,
  }));
  if (input.kind === "registration" && services.length) throw new ServiceError("Registration has no budget.", "services");
  if (services.length > MAX_ITEMS) throw new ServiceError(`A budget can have up to ${MAX_ITEMS} items.`, "services");
  const seen = new Set<string>();
  for (const s of services) {
    if (s.name.length < 2 || s.name.length > 60) throw new ServiceError("Every budget item needs a name (2 to 60 characters).", "services");
    if (seen.has(s.name.toLowerCase())) throw new ServiceError(`${s.name} is in the budget twice. Combine them into one item.`, "services");
    seen.add(s.name.toLowerCase());
    if (s.basis !== "total" && s.basis !== "per_member") throw new ServiceError(`Say how ${s.name} is priced.`, "services");
    requireAmount(s.plannedAmount, "services", `The ${s.name} amount`);
    if ((s.note?.length ?? 0) > 80) throw new ServiceError(`Keep the ${s.name} note under 80 characters.`, "services");
    if ((s.supplier?.length ?? 0) > 80) throw new ServiceError(`Keep the ${s.name} supplier under 80 characters.`, "services");
  }
  const headcount = input.expectedHeadcount ?? null;
  if (headcount != null && (!Number.isInteger(headcount) || headcount <= 0)) throw new ServiceError("The expected headcount must be a whole number above zero.", "expectedHeadcount");
  if (headcount == null && services.some((s) => s.basis === "per_member"))
    throw new ServiceError("Enter the expected headcount: some items are priced per person.", "expectedHeadcount");
  const support = input.churchSupportAmount ?? 0;
  if (!Number.isInteger(support) || support < 0) throw new ServiceError("Church support can't be negative.", "churchSupportAmount");

  const fee = input.feePerMember ?? suggestFee({ services, expectedHeadcount: headcount, churchSupportAmount: support });
  if (fee == null) throw new ServiceError("Enter the amount per member, or a budget and headcount to work it out.", "feePerMember");
  requireAmount(fee, "feePerMember", "The amount per member");

  return {
    values: {
      kind: input.kind,
      name,
      venue: input.venue?.trim() || null,
      activityDate: input.activityDate,
      collectionStart,
      deadline: input.deadline,
      feePerMember: fee,
      expectedHeadcount: headcount,
      churchSupportAmount: support,
    },
    services,
  };
}

export async function createActivity(db: Db, input: ActivityInput, now = new Date()) {
  const { values, services } = validate(input, eatDate(now));
  return db.transaction(async (raw) => {
    const tx = raw as Db;
    const a = await repo.insertActivity(tx, values);
    await syncServices(tx, a.id, services);
    return { activityId: a.id, feePerMember: a.feePerMember };
  });
}

/** Edit an open activity. The amount per member can't change once collection has started. */
export async function updateActivity(db: Db, id: number, input: ActivityInput, now = new Date()) {
  const today = eatDate(now);
  const { values, services } = validate(input, today);
  return db.transaction(async (raw) => {
    const tx = raw as Db;
    const current = await repo.activityById(tx, id, { lock: true });
    if (!current) throw new ServiceError("This activity no longer exists.");
    if (current.status === "closed") throw new ServiceError("A closed activity can't be edited. Reopen it first.");
    const started = current.collectionStart <= today || (await repo.allocationCount(tx, id)) > 0;
    if (started && values.feePerMember !== current.feePerMember)
      throw new ServiceError("Collection has started, so the amount per member is locked. Cover cost changes from the kitty.", "feePerMember");
    await repo.updateActivityRow(tx, id, values);
    await syncServices(tx, id, services);
    return { activityId: id };
  });
}

type ValidItem = ReturnType<typeof validate>["services"][number];

/**
 * Save the budget items in place: existing items are updated by id, new ones added, missing
 * ones removed. Keeping ids means costs already linked to "Transport" stay linked when it's
 * renamed or repriced. An item with linked costs can't be removed.
 */
async function syncServices(tx: Db, activityId: number, items: ValidItem[]) {
  const existing = await repo.servicesOf(tx, activityId);
  const ids = new Set(existing.map((s) => s.id));
  for (const item of items)
    if (item.id != null && !ids.has(item.id)) throw new ServiceError("A budget item changed while you were editing. Reload and try again.", "services");
  const kept = new Set(items.flatMap((i) => (i.id == null ? [] : [i.id])));
  const removed = existing.filter((s) => !kept.has(s.id));
  const linked = await repo.linkedCostsByService(
    tx,
    removed.map((s) => s.id),
  );
  const blocked = removed.find((s) => (linked.get(s.id) ?? 0) > 0);
  if (blocked)
    throw new ServiceError(`${blocked.name} has costs linked to it, so it can't be removed. Edit it instead, or unlink those costs first.`, "services");

  await repo.deleteServices(
    tx,
    removed.map((s) => s.id),
  );
  const row = (i: ValidItem) => ({ name: i.name, basis: i.basis, plannedAmount: i.plannedAmount, note: i.note, supplier: i.supplier, position: i.position });
  for (const item of items) if (item.id != null) await repo.updateService(tx, item.id, row(item));
  await repo.insertServices(tx, activityId, items.filter((i) => i.id == null).map(row));
}

/** Add members expected to take part (so "Not paid" can be shown for them). */
export async function addExpectedParticipants(db: Db, activityId: number, memberIds: number[]) {
  const a = await repo.activityById(db, activityId);
  if (!a) throw new ServiceError("This activity no longer exists.");
  await repo.upsertParticipants(db, activityId, [...new Set(memberIds)], "expected");
  return { activityId };
}

/**
 * Expect everyone who paid this year's registration (the year's member roster, §4.1) to take
 * part. Returns how many members that is.
 */
export async function expectRegisteredMembers(db: Db, activityId: number) {
  const a = await repo.activityById(db, activityId);
  if (!a) throw new ServiceError("This activity no longer exists.");
  if (a.kind === "registration") throw new ServiceError("Registration's members are the people who pay it.");
  const reg = await repo.registrationOfYear(db, a.activityDate.slice(0, 4));
  if (!reg) throw new ServiceError(`There's no registration for ${a.activityDate.slice(0, 4)} yet.`);
  const ids = (await repo.paidByMember(db, reg.id)).filter((p) => p.paid > 0).map((p) => p.memberId);
  if (!ids.length) throw new ServiceError(`Nobody has paid ${reg.name} yet.`);
  await repo.upsertParticipants(db, activityId, ids, "expected");
  return { activityId, added: ids.length, registration: reg.name };
}

/** Set one participant's status, e.g. withdrawn when they won't attend (no longer counted as owing). */
export async function setParticipantStatus(db: Db, activityId: number, memberId: number, status: "expected" | "confirmed" | "withdrawn") {
  const a = await repo.activityById(db, activityId);
  if (!a) throw new ServiceError("This activity no longer exists.");
  await repo.upsertParticipants(db, activityId, [memberId], status, true);
  return { activityId };
}

/** Delete an activity entered by mistake. Refused once any money is recorded against it. */
export async function deleteActivity(db: Db, id: number) {
  return db.transaction(async (raw) => {
    const tx = raw as Db;
    const a = await repo.activityById(tx, id, { lock: true });
    if (!a) throw new ServiceError("This activity no longer exists.");
    if ((await repo.allocationCount(tx, id)) > 0)
      throw new ServiceError(`${a.name} has payments or costs recorded against it, so it can't be deleted. Close it instead.`);
    await repo.deleteActivityRow(tx, id);
    return { activityId: id, name: a.name };
  });
}

/** Close: the result (collected − spent) moves to the kitty, and nothing is held for it any more. */
export async function closeActivity(db: Db, id: number, closedAt = new Date()) {
  return db.transaction(async (raw) => {
    const tx = raw as Db;
    const a = await repo.activityById(tx, id, { lock: true });
    if (!a) throw new ServiceError("This activity no longer exists.");
    if (a.status === "closed") throw new ServiceError(`${a.name} is already closed.`);
    const totals = (await repo.activityTotals(tx, [id])).get(id) ?? { collected: 0, spent: 0 };
    const result = totals.collected - totals.spent;
    await repo.updateActivityRow(tx, id, { status: "closed", closedAt, resultToKitty: result });
    return { activityId: id, resultToKitty: result };
  });
}

export async function reopenActivity(db: Db, id: number) {
  const a = await repo.activityById(db, id);
  if (!a) throw new ServiceError("This activity no longer exists.");
  if (a.status === "open") throw new ServiceError(`${a.name} is already open.`);
  await repo.updateActivityRow(db, id, { status: "open", closedAt: null, resultToKitty: null });
  return { activityId: id };
}

export type ParticipantStanding = "paid" | "late" | "partial" | "not_paid" | "withdrawn";

/** Everything §4.5 asks for: per-participant standing, collected vs expected, spent vs budget. */
export async function activityStatus(db: Db, id: number, now = new Date()) {
  const a = await repo.activityById(db, id);
  if (!a) return null;
  const [services, spentBy, participants, paid, totalsMap, others] = await Promise.all([
    repo.servicesOf(db, id),
    repo.spentByService(db, id),
    repo.participantsOf(db, id),
    repo.paidByMember(db, id),
    repo.activityTotals(db, [id]),
    repo.otherPayersByMember(db, id),
  ]);
  const totals = totalsMap.get(id) ?? { collected: 0, spent: 0 };
  const paidBy = new Map(paid.map((p) => [p.memberId, p]));
  const today = eatDate(now);

  const people = participants.map((p) => {
    const got = paidBy.get(p.memberId);
    const amount = got?.paid ?? 0;
    const standing: ParticipantStanding =
      p.status === "withdrawn" ? "withdrawn" : amount >= a.feePerMember ? (got?.late ? "late" : "paid") : amount > 0 ? "partial" : "not_paid";
    return { memberId: p.memberId, name: p.fullName, standing, paid: amount, balance: a.feePerMember - amount, lastPaidAt: got?.lastPaidAt ?? null, paidBy: others.get(p.memberId) ?? [] };
  });
  const counted = people.filter((p) => p.standing !== "withdrawn");
  const fromMembers = paid.reduce((s, p) => s + p.paid, 0);
  const headcount = a.expectedHeadcount ?? counted.length;
  const budget = services.map((s) => ({
    id: s.id,
    name: s.name,
    basis: s.basis,
    /** Per person, or the fixed total. */
    amount: s.plannedAmount,
    headcount,
    note: s.note,
    supplier: s.supplier,
    planned: lineTotal(s, headcount) ?? 0,
    spent: spentBy.get(s.id) ?? 0,
  }));

  return {
    activity: a,
    phase: a.status === "closed" ? "closed" : a.collectionStart > today ? "planned" : today > a.deadline ? "past_deadline" : "collecting",
    participants: people,
    collected: totals.collected,
    fromMembers,
    otherIncome: totals.collected - fromMembers, // church support for the activity
    expected: a.feePerMember * counted.length,
    spent: totals.spent,
    budget,
    plannedTotal: budgetTotal(services, headcount) ?? 0,
    unbudgetedSpent: spentBy.get(null) ?? 0, // costs for the activity as a whole (e.g. sent to the organising secretary) and M-PESA fees
    surplus: totals.collected - totals.spent,
  };
}
