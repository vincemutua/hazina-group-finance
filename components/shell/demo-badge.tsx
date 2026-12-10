"use client";

import { useState, useTransition } from "react";
import { LoaderCircle, RotateCcw } from "lucide-react";
import { toast } from "sonner";
import { resetDemo } from "@/lib/actions/demo";

/** "Demo data" badge (§14). Where allowed, tapping it offers Reset demo. */
export function DemoBadge({ canReset }: { canReset: boolean }) {
  const [open, setOpen] = useState(false);
  const [pending, start] = useTransition();
  const badge = "rounded-full bg-warning/15 px-3 py-1 text-xs font-semibold text-warning ring-1 ring-warning/30";
  if (!canReset) return <span className={badge}>Demo data</span>;
  return (
    <div className="relative">
      <button type="button" className={badge} onClick={() => setOpen((o) => !o)} aria-expanded={open}>
        Demo data
      </button>
      {open && (
        <div className="absolute right-0 z-50 mt-2 w-64 rounded-2xl bg-popover p-4 text-sm shadow-lg ring-1 ring-border">
          <p className="text-muted-foreground">Every record is replaced with the made-up demo year, as it was at the start.</p>
          <button
            type="button"
            disabled={pending}
            onClick={() =>
              start(async () => {
                const r = await resetDemo();
                if (r.ok) toast.success("Demo reset.");
                else toast.error(r.error);
                setOpen(false);
              })
            }
            className="mt-3 inline-flex h-9 items-center gap-1.5 rounded-full bg-primary px-3.5 text-sm font-semibold text-primary-foreground disabled:opacity-60"
          >
            {pending ? <LoaderCircle className="size-4 animate-spin" /> : <RotateCcw className="size-4" />} Reset demo
          </button>
        </div>
      )}
    </div>
  );
}
