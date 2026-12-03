// The suggested amount per member (requirements §4.1). Pure, so the activity form can show
// it as the treasurer types, and the service applies exactly the same rule on save.
//
//   (fixed costs + per-member costs × headcount − church support) ÷ headcount, rounded up to Ksh 50

export type ServiceLine = { name: string; basis: "per_member" | "total"; plannedAmount: number };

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
