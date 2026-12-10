// Budget arithmetic (requirements §4.1). Pure, so the activity form can show it as the treasurer
// types, and the service applies exactly the same rules on save.
//
//   item total  = amount × expected headcount (per person) or the amount (fixed total)
//   budget      = sum of the item totals
//   suggestion  = (budget − church support) ÷ expected headcount, rounded up to Ksh 50

export type ServiceLine = {
  /** The saved item's id when editing, so costs linked to it stay linked. */
  id?: number | null;
  name: string;
  basis: "per_member" | "total";
  plannedAmount: number;
  note?: string | null;
  supplier?: string | null;
};

/** Round up to the next Ksh 50 (5,000 cents). */
const ROUND = 5_000;

/** What one item costs in all, or null when it's priced per person and there's no headcount. */
export function lineTotal(line: Pick<ServiceLine, "basis" | "plannedAmount">, headcount: number | null | undefined): number | null {
  if (line.basis === "total") return line.plannedAmount;
  return headcount && headcount > 0 ? line.plannedAmount * headcount : null;
}

/** The budget: the sum of every item, or null while a per-person item can't be totalled yet. */
export function budgetTotal(lines: Pick<ServiceLine, "basis" | "plannedAmount">[], headcount: number | null | undefined): number | null {
  let sum = 0;
  for (const l of lines) {
    const t = lineTotal(l, headcount);
    if (t == null) return null;
    sum += t;
  }
  return sum;
}

/** The fee the budget suggests, or null when there isn't enough to work it out. */
export function suggestFee(input: { services: ServiceLine[]; expectedHeadcount?: number | null; churchSupportAmount?: number | null }): number | null {
  const headcount = input.expectedHeadcount ?? 0;
  if (!input.services.length || headcount <= 0) return null;
  const budget = budgetTotal(input.services, headcount) ?? 0;
  const raw = (budget - (input.churchSupportAmount ?? 0)) / headcount;
  if (raw <= 0) return null;
  return Math.ceil(raw / ROUND) * ROUND;
}
