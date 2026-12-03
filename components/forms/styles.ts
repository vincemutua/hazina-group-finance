import { cn } from "@/lib/utils";

// Shared look for Hazina's forms (entry, member, payer, activity, deposit).

export const inputClass =
  "h-11 w-full rounded-(--radius-inner) bg-transparent px-3.5 text-base ring-1 ring-border outline-none placeholder:text-muted-foreground focus-visible:ring-2 focus-visible:ring-ring aria-invalid:ring-destructive disabled:opacity-60 md:text-sm";

/** A pill toggle (aria-pressed buttons). */
export const chip = (on: boolean) =>
  cn(
    "flex h-10 items-center gap-1.5 rounded-full px-4 text-sm font-medium ring-1 transition-colors",
    on ? "bg-primary text-primary-foreground ring-primary" : "ring-border hover:bg-accent",
  );

export const cardClass = "flex flex-col gap-5 rounded-(--radius-card) bg-card p-(--space-card) ring-1 ring-border";

export const primaryButton =
  "flex h-12 items-center justify-center gap-2 rounded-full bg-primary px-6 text-sm font-medium text-primary-foreground transition-opacity disabled:opacity-50";

export const secondaryButton =
  "flex h-10 items-center justify-center gap-2 rounded-full px-4 text-sm font-medium ring-1 ring-border transition-colors hover:bg-accent disabled:opacity-50";

/** "1,250.50" or "1250" typed in shillings -> integer cents. */
export const toCents = (ksh: string) => Math.round(Number(ksh.replace(/[^\d.]/g, "") || 0) * 100);
/** Integer cents -> the plain number to put back in an input ("1250.5"). */
export const toKshInput = (cents: number) => String(cents / 100);
