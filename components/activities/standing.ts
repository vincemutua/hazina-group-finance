// How a participant's standing reads, everywhere it's shown (activity page, reports).
export type Standing = "paid" | "late" | "partial" | "not_paid" | "withdrawn";

export const STANDING: Record<Standing, { label: string; className: string }> = {
  paid: { label: "Paid", className: "bg-success/15 text-success" },
  late: { label: "Paid late", className: "bg-primary/15 text-primary" },
  partial: { label: "Partial", className: "bg-chart-4/20 text-foreground" },
  not_paid: { label: "Not paid", className: "bg-destructive/15 text-destructive" },
  withdrawn: { label: "Withdrawn", className: "bg-secondary text-muted-foreground ring-1 ring-border" },
};
