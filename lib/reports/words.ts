// Words shared by the report screens, PDFs and Excel files, so they all read the same.

import { formatKsh } from "@/lib/format";

export const PHASE_LABEL: Record<string, string> = { planned: "Planned", collecting: "Collecting", past_deadline: "Past deadline", closed: "Closed" };

export const STANDING_LABEL: Record<string, string> = { paid: "Paid", late: "Paid late", partial: "Partial", not_paid: "Not paid", withdrawn: "Withdrawn" };

/** Spending linked to the activity but not to one budget item (money sent to the organising secretary, M-PESA charges). */
export const UNLINKED_SPENDING = "Not linked to an item";

/** The working beside a budget item, as in a notebook: "Ksh 800 per person × 35 · 3 crates · Supplier". */
export function budgetItemDetails(b: { basis: "per_member" | "total"; amount: number; headcount: number; note: string | null; supplier?: string | null }, { supplier = true } = {}) {
  const parts = [
    b.basis === "per_member" ? `${formatKsh(b.amount, { decimals: false })} per person × ${b.headcount}` : null,
    b.note,
    supplier ? b.supplier : null,
  ];
  return parts.filter(Boolean).join(" · ");
}

/** What an activity cost was for: its budget line, or the charge / refund it is. */
export function costPurpose(c: { categorySlug: string; member: string | null; service: string | null; note: string | null; category: string }) {
  if (c.categorySlug === "fees") return "M-PESA charge";
  if (c.categorySlug === "refund") return `Refund${c.member ? ` to ${c.member}` : ""}`;
  return c.service ?? c.note ?? c.category;
}

/** One balance check in words (§10.1c), for the report screen, PDF and Excel alike. */
export function balanceWords(c: { account: string; checkedAt: Date; actualBalance: number; difference: number; status: string; note: string | null } | null, account: "wallet" | "cash") {
  const what = account === "wallet" ? "M-PESA balance" : "Cash count";
  if (!c) return { label: what, value: "Not checked this month", ok: account === "cash" };
  const when = new Intl.DateTimeFormat("en-KE", { timeZone: "Africa/Nairobi", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }).format(c.checkedAt);
  const ksh = (cents: number) => `Ksh ${(cents / 100).toLocaleString("en-KE", { maximumFractionDigits: 2 })}`;
  const gap = ksh(Math.abs(c.difference));
  const value =
    c.status === "balanced"
      ? `${ksh(c.actualBalance)} · Balanced`
      : c.status === "explained"
        ? `${ksh(c.actualBalance)} · ${gap} ${c.difference < 0 ? "short" : "over"}, explained${c.note ? `: ${c.note}` : ""}`
        : `${ksh(c.actualBalance)} · ${gap} ${c.difference < 0 ? "short" : "over"}`;
  return { label: `${what} (${when})`, value, ok: c.status !== "difference" };
}
