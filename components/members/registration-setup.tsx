"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { LoaderCircle } from "lucide-react";
import { createRegistrationAction } from "@/lib/actions/people";
import { buttonPrimary } from "@/components/cards/card";
import { inputClass } from "@/components/forms/controls";
import { cn } from "@/lib/utils";

/** Set up the year's registration (§5): one fixed fee for every member. */
export function RegistrationSetup({ year }: { year: number }) {
  const router = useRouter();
  const [fee, setFee] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  return (
    <form
      className="flex flex-wrap items-end gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        setError(null);
        start(async () => {
          const r = await createRegistrationAction({ year, amountPerPerson: fee });
          if (!r.ok) return setError(r.error);
          router.refresh();
        });
      }}
    >
      <label className="flex flex-col gap-1.5 text-sm font-medium">
        Fee per member (Ksh)
        <input value={fee} onChange={(e) => setFee(e.target.value)} inputMode="decimal" placeholder="e.g. 100" className={cn(inputClass, "w-36 tabular")} />
      </label>
      <button type="submit" disabled={pending || !fee} className={buttonPrimary}>
        {pending && <LoaderCircle className="size-4 animate-spin" />} Set up Registration {year}
      </button>
      {error && <p className="w-full text-sm text-destructive">{error}</p>}
    </form>
  );
}
