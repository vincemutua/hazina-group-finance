"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { LoaderCircle } from "lucide-react";
import { formatKsh } from "@/lib/format";
import { closeActivityNow, removeActivity, reopenActivityNow } from "@/lib/activities/actions";
import { secondaryButton } from "@/components/forms/styles";

/** Close (result to the kitty), reopen, or delete an activity with no money recorded. */
export function ActivityActions({ id, name, closed, surplus, canDelete }: { id: number; name: string; closed: boolean; surplus: number; canDelete: boolean }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [confirming, setConfirming] = useState<"close" | "delete" | null>(null);

  const go = (what: "close" | "reopen" | "delete") =>
    startTransition(async () => {
      const result = what === "close" ? await closeActivityNow(id) : what === "reopen" ? await reopenActivityNow(id) : await removeActivity(id);
      setConfirming(null);
      if (!result.ok) return void toast.error(result.error);
      if (what === "delete") {
        toast.success(`${name} deleted`);
        router.push("/activities");
      } else toast.success(what === "close" ? `${name} closed` : `${name} reopened`);
    });

  if (confirming)
    return (
      <div className="flex flex-col gap-3 rounded-(--radius-inner) bg-secondary p-4 ring-1 ring-border sm:flex-row sm:items-center">
        <p className="text-sm sm:flex-1">
          {confirming === "close"
            ? surplus >= 0
              ? `Close ${name}? The surplus of ${formatKsh(surplus, { decimals: false })} moves to the kitty.`
              : `Close ${name}? The shortfall of ${formatKsh(-surplus, { decimals: false })} is drawn from the kitty.`
            : `Delete ${name}? This can't be undone.`}
        </p>
        <div className="flex gap-2">
          <button type="button" onClick={() => setConfirming(null)} disabled={pending} className={secondaryButton}>Cancel</button>
          <button
            type="button"
            onClick={() => go(confirming)}
            disabled={pending}
            className={`flex h-10 items-center gap-2 rounded-full px-4 text-sm font-medium ${confirming === "delete" ? "bg-destructive text-white" : "bg-primary text-primary-foreground"} disabled:opacity-50`}
          >
            {pending && <LoaderCircle className="size-4 animate-spin" />}
            {confirming === "close" ? "Close activity" : "Delete"}
          </button>
        </div>
      </div>
    );

  return (
    <div className="flex flex-wrap gap-2">
      {closed ? (
        <button type="button" onClick={() => go("reopen")} disabled={pending} className={secondaryButton}>
          {pending && <LoaderCircle className="size-4 animate-spin" />} Reopen
        </button>
      ) : (
        <button type="button" onClick={() => setConfirming("close")} className={secondaryButton}>Close activity</button>
      )}
      {canDelete && (
        <button type="button" onClick={() => setConfirming("delete")} className={`${secondaryButton} text-destructive`}>Delete</button>
      )}
    </div>
  );
}
