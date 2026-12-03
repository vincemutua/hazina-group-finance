// Pure helpers behind the sorting form: turning suggestions into editable lines,
// filling amounts sensibly, and checking the form before it can be confirmed.

import type { InboxData, InboxPayment } from "@/lib/data/inbox-core";
import type { SortInput } from "@/lib/inbox/actions";
import type { KittyIncome } from "@/lib/services/payments";
import { splitEvenly, type Plan, type PlanLine } from "@/lib/matching/suggest";

/** "a:<activityId>" for an activity (or registration), "c:<slug>" for a kitty category (donation…). */
export type Purpose = string;

export type Line = {
  key: string;
  memberId: number | null;
  newMemberName: string | null;
  purpose: Purpose;
  amount: number; // cents
};

/** Every activity payment is for a member; kitty money (a donation) may have none. */
export const needsMember = (p: Purpose) => p.startsWith("a:");
export const isKitty = (p: Purpose) => p.startsWith("c:");

let seq = 0;
export const lineKey = () => `l${++seq}`;

export const purposeOf = (l: Pick<PlanLine, "activityId" | "category">): Purpose =>
  l.activityId ? `a:${l.activityId}` : `c:${l.category}`;

export function linesFromPlan(plan: Plan): Line[] {
  return plan.lines.map((l) => ({
    key: lineKey(),
    memberId: l.memberId,
    newMemberName: null,
    purpose: purposeOf(l),
    amount: l.amount,
  }));
}

/** What a member still owes on an activity purpose, or null when there's no fixed fee. */
export function owing(data: InboxData, memberId: number | null, purpose: Purpose): number | null {
  if (!memberId || !purpose.startsWith("a:")) return null;
  const id = Number(purpose.slice(2));
  const fee = data.activities.find((a) => a.id === id)?.fee;
  if (!fee) return null;
  return Math.max(0, fee - (data.paid[`${memberId}:${id}`] ?? 0));
}

/**
 * Fill in amounts: when every line is an activity and what's owed adds up to the payment,
 * use what's owed (handles part-paid balances). Otherwise split evenly in whole shillings.
 */
export function autoAmounts(lines: Line[], total: number, data: InboxData): Line[] {
  if (!lines.length) return lines;
  const owed = lines.map((l) => owing(data, l.memberId, l.purpose));
  if (owed.every((o): o is number => o != null && o > 0) && owed.reduce((s, o) => s + o, 0) === total) {
    return lines.map((l, i) => ({ ...l, amount: owed[i] }));
  }
  const even = splitEvenly(total, lines.length);
  return lines.map((l, i) => ({ ...l, amount: even[i] }));
}

/** The plan to pre-fill: only confident ones. Low-confidence plans stay one tap away. */
export function initialLines(payment: InboxPayment, payerKey: string, linked: number[]): { lines: Line[]; plan: string | null } {
  const top = payment.suggestion.plans[payerKey]?.[0];
  if (top && top.confidence !== "low") return { lines: linesFromPlan(top), plan: top.key };
  if (linked.length === 1) {
    return {
      lines: [{ key: lineKey(), memberId: linked[0], newMemberName: null, purpose: "", amount: payment.amount }],
      plan: null,
    };
  }
  return { lines: [], plan: null };
}

export type Check = { ok: true } | { ok: false; reason: string };

export function checkForm(lines: Line[], total: number): Check {
  if (!lines.length) return { ok: false, reason: "Pick who it's for, or choose the kitty" };
  if (lines.some((l) => !l.purpose)) return { ok: false, reason: "Pick what it's for" };
  if (lines.some((l) => needsMember(l.purpose) && !l.memberId && !l.newMemberName))
    return { ok: false, reason: "Pick a member for each line" };
  if (lines.some((l) => l.amount <= 0)) return { ok: false, reason: "Every line needs an amount" };
  const left = total - lines.reduce((s, l) => s + l.amount, 0);
  if (left !== 0) return { ok: false, reason: left > 0 ? "Assign the rest" : "Too much assigned" };
  return { ok: true };
}

export function toInput(transactionId: number, payerId: number | null, lines: Line[]): SortInput {
  return {
    transactionId,
    payerId,
    lines: lines.map((l) => ({
      memberId: l.memberId,
      newMemberName: l.memberId ? null : l.newMemberName,
      activityId: needsMember(l.purpose) ? Number(l.purpose.slice(2)) : null,
      kittyCategory: isKitty(l.purpose) ? (l.purpose.slice(2) as KittyIncome) : null,
      amount: l.amount,
    })),
  };
}
