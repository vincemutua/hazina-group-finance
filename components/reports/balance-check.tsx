"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { LoaderCircle } from "lucide-react";
import { recordBalanceCheckAction } from "@/lib/actions/reports";
import { buttonPrimary } from "@/components/cards/card";
import { inputClass } from "@/components/forms/controls";
import { cn } from "@/lib/utils";

/** Type the real M-PESA balance (from the M-PESA app or the last SMS); Hazina compares (§8). */
export function BalanceCheckForm({ month, current }: { month: string; current: boolean }) {
  const router = useRouter();
  const [value, setValue] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  return (
    <form
      className="flex flex-wrap items-end gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        setError(null);
        start(async () => {
          const r = await recordBalanceCheckAction({ month, actualBalance: value });
          if (!r.ok) return setError(r.error);
          setValue("");
          router.refresh();
        });
      }}
    >
      <label className="flex flex-col gap-1.5 text-sm font-medium">
        {current ? "M-PESA balance now (Ksh)" : "M-PESA balance at the month's end (Ksh)"}
        <input value={value} onChange={(e) => setValue(e.target.value)} inputMode="decimal" placeholder="e.g. 21,625" className={cn(inputClass, "w-44 tabular")} />
      </label>
      <button type="submit" disabled={pending || !value} className={buttonPrimary}>
        {pending && <LoaderCircle className="size-4 animate-spin" />} Check
      </button>
      {error && <p className="w-full text-sm text-destructive">{error}</p>}
    </form>
  );
}
