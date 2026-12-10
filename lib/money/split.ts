/**
 * Share an amount (cents) evenly across `n` members. Shares differ by at most one cent; any
 * remainder goes to the first members, so the shares always add up to the amount.
 */
export function splitEvenly(amount: number, n: number): number[] {
  if (!Number.isInteger(n) || n < 1) return [];
  const base = Math.floor(amount / n);
  const rest = amount - base * n;
  return Array.from({ length: n }, (_, i) => base + (i < rest ? 1 : 0));
}

/** Common spending items, offered as suggestions (the treasurer can type any other). */
export const ITEMS = ["Transport", "Food", "Snacks", "Water", "Venue", "Entry fee", "Offertory", "Mass stipend", "Decorations", "Other"] as const;

/** "  transport " → "Transport": one spelling per item so totals group together. */
export function tidyItem(item: string) {
  const t = item.trim().replace(/\s+/g, " ");
  const known = ITEMS.find((i) => i.toLowerCase() === t.toLowerCase());
  return known ?? t.charAt(0).toUpperCase() + t.slice(1);
}

/** What M-PESA transaction costs are shown as in spending breakdowns. */
export const FEES_ITEM = "M-PESA charges";
