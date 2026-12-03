// Activities (requirements §4.1, §4.5, §4.6): plan, collect, close.
//
// The fee is the same for every member. It can be suggested from the budget:
//   (fixed costs + per-member costs × headcount − church support) ÷ headcount, rounded up.
// Once collection starts the fee is locked. Closing an activity fixes its result: the surplus
// moves to the kitty, or the shortfall is drawn from it.

import type { Db } from "@/db/client";
import * as repo from "@/lib/repositories/activities";
import { eatDate } from "@/lib/data/time";
import { requireAmount, ServiceError } from "./result";

export type ServiceLine = { name: string; basis: "per_member" | "total"; plannedAmount: number };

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

/** Round up to the next Ksh 50 (5,000 cents). */
const ROUND = 5_000;

/** The fee the budget suggests, or null when there isn't enough to work it out. */
export function suggestFee(input: { services: ServiceLine[]; expectedHeadcount?: number | null; churchSupportAmount?: number | null }): number | null {
  const fixed = input.services.filter((s) => s.basis === "total").reduce((t, s) => t + s.plannedAmount, 0);
  const perMember = input.services.filter((s) => s.basis === "per_member").reduce((t, s) => t + s.plannedAmount, 0);
  if (!fixed && !perMember) return null;
  const headcount = input.expectedHeadcount ?? 0;
  if (fixed && headcount <= 0) return null;
  const raw = headcount > 0 ? (fixed + perMember * headcount - (input.churchSupportAmount ?? 0)) / headcount : perMember;
  if (raw <= 0) return null;
  return Math.ceil(raw / ROUND) * ROUND;
}

const ISO = /^\d{4}-\d{2}-\d{2}$/;

function validate(input: ActivityInput, today: string) {
  const name = input.name.trim().replace(/\s+/g, " ");
  if (name.length < 2 || name.length > 80) throw new ServiceError("Give the activity a name (2 to 80 characters).", "name");
  const collectionStart = input.collectionStart || today;
  for (const [field, v] of [["activityDate", input.activityDate], ["collectionStart", collectionStart], ["deadline", input.deadline]] as const)
    if (!ISO.test(v) || Number.isNaN(Date.parse(v))) throw new ServiceError("That date isn't valid.", field);
  if (input.deadline < collectionStart) throw new ServiceError("The payment deadline is before collection starts.", "deadline");
  if (input.activityDate < collectionStart) throw new ServiceError("The activity date is before collection starts.", "activityDate");

  const services = (input.services ?? []).map((s) => ({ ...s, name: s.name.trim().replace(/\s+/g, " ") }));
  for (const s of services) {
    if (s.name.length < 2) throw new ServiceError("Every budget line needs a name.", "services");
    requireAmount(s.plannedAmount, "services", `The ${s.name} amount`);
  }
  if (input.kind === "registration" && services.length) throw new ServiceError("Registration has no budget lines.", "services");
  const headcount = input.expectedHeadcount ?? null;
  if (headcount != null && (!Number.isInteger(headcount) || headcount <= 0)) throw new ServiceError("The expected headcount must be a whole number above zero.", "expectedHeadcount");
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
    await repo.replaceServices(tx, a.id, services);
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
    await repo.replaceServices(tx, id, services);
    return { activityId: id };
  });
}

/** Add members expected to take part (so "Not paid" can be shown for them). */
export async function addExpectedParticipants(db: Db, activityId: number, memberIds: number[]) {
  const a = await repo.activityById(db, activityId);
  if (!a) throw new ServiceError("This activity no longer exists.");
  await repo.upsertParticipants(db, activityId, [...new Set(memberIds)], "expected");
  return { activityId };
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
  const [services, spentBy, participants, paid, totalsMap] = await Promise.all([
    repo.servicesOf(db, id),
    repo.spentByService(db, id),
    repo.participantsOf(db, id),
    repo.paidByMember(db, id),
    repo.activityTotals(db, [id]),
  ]);
  const totals = totalsMap.get(id) ?? { collected: 0, spent: 0 };
  const paidBy = new Map(paid.map((p) => [p.memberId, p]));
  const today = eatDate(now);

  const people = participants.map((p) => {
    const got = paidBy.get(p.memberId);
    const amount = got?.paid ?? 0;
    const standing: ParticipantStanding =
      p.status === "withdrawn" ? "withdrawn" : amount >= a.feePerMember ? (got?.late ? "late" : "paid") : amount > 0 ? "partial" : "not_paid";
    return { memberId: p.memberId, name: p.fullName, standing, paid: amount, balance: a.feePerMember - amount, lastPaidAt: got?.lastPaidAt ?? null };
  });
  const counted = people.filter((p) => p.standing !== "withdrawn");
  const fromMembers = paid.reduce((s, p) => s + p.paid, 0);
  const headcount = a.expectedHeadcount ?? counted.length;
  const budget = services.map((s) => {
    const planned = s.basis === "total" ? s.plannedAmount : s.plannedAmount * headcount;
    return { id: s.id, name: s.name, basis: s.basis, planned, spent: spentBy.get(s.id) ?? 0 };
  });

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
    plannedTotal: budget.reduce((s, b) => s + b.planned, 0),
    unbudgetedSpent: spentBy.get(null) ?? 0, // M-PESA fees and costs not linked to a budget line
    surplus: totals.collected - totals.spent,
  };
}
