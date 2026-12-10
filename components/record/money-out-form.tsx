"use client";

import type { ParsedSms } from "@/lib/sms/parse";
import type { RecordOptions } from "@/lib/data/record";

/** Money out: built in step 4. */
export function MoneyOutForm({}: { options: RecordOptions; parsed: { sms: ParsedSms; n: number } | null }) {
  return <p className="rounded-(--radius-card) bg-card p-(--space-card) text-sm text-muted-foreground ring-1 ring-border">Recording money out comes next.</p>;
}
