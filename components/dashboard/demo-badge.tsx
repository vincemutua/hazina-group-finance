"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";
import { LoaderCircle, RotateCcw } from "lucide-react";
import { resetDemo } from "@/lib/demo/actions";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { secondaryButton } from "@/components/forms/styles";

/** "Demo" on a phone's narrow top bar, "Demo data" from tablet width up. */
function Label() {
  return (
    <>
      <span className="sm:hidden">Demo</span>
      <span className="hidden sm:inline">Demo data</span>
    </>
  );
}

const pill = "rounded-full bg-primary/15 px-3 py-1 text-xs font-medium text-primary";

/**
 * "Demo data" label (requirements §10.3). Where Reset demo is allowed it opens a confirmation
 * that replaces every record with the demo scenario again.
 */
export function DemoBadge({ canReset }: { canReset: boolean }) {
  const [open, setOpen] = useState(false);
  const [pending, startTransition] = useTransition();

  if (!canReset)
    return (
      <span title="Invented names and numbers, for trying Hazina out" className={`${pill} shrink-0`}>
        <Label />
      </span>
    );

  const reset = () =>
    startTransition(async () => {
      const result = await resetDemo();
      if (!result.ok) return void toast.error(result.error);
      setOpen(false);
      toast.success(`Demo reset: ${result.members} members and ${result.activities} activities, as at the start.`);
    });

  return (
    <Dialog open={open} onOpenChange={(next) => !pending && setOpen(next)}>
      <DialogTrigger className={`${pill} flex shrink-0 items-center gap-1.5 transition-colors hover:bg-primary/25`} title="Demo data: invented names and numbers. Click to reset.">
        <Label /> <RotateCcw className="size-3" aria-hidden />
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Reset the demo?</DialogTitle>
          <DialogDescription>
            Every record is replaced with the demo scenario: invented members, payments, activities and the kitty, as they were at the
            start. Anything you added or changed while trying Hazina out is removed. This takes a few seconds.
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <button type="button" onClick={() => setOpen(false)} disabled={pending} className={secondaryButton}>
            Cancel
          </button>
          <button
            type="button"
            onClick={reset}
            disabled={pending}
            className="flex h-10 items-center justify-center gap-2 rounded-full bg-destructive px-4 text-sm font-medium text-white disabled:opacity-50"
          >
            {pending ? <LoaderCircle className="size-4 animate-spin" /> : <RotateCcw className="size-4" />}
            {pending ? "Resetting…" : "Reset demo"}
          </button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
