// Words shared by the report screens, PDFs and Excel files, so they all read the same.

export const PHASE_LABEL: Record<string, string> = { planned: "Planned", collecting: "Collecting", past_deadline: "Past deadline", closed: "Closed" };

export const STANDING_LABEL: Record<string, string> = { paid: "Paid", late: "Paid late", partial: "Partial", not_paid: "Not paid", withdrawn: "Withdrawn" };

/** What an activity cost was for: its budget line, or the charge / refund it is. */
export function costPurpose(c: { categorySlug: string; member: string | null; service: string | null; note: string | null; category: string }) {
  if (c.categorySlug === "fees") return "M-PESA charge";
  if (c.categorySlug === "refund") return `Refund${c.member ? ` to ${c.member}` : ""}`;
  return c.service ?? c.note ?? c.category;
}
