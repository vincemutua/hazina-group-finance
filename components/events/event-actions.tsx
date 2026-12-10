"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { CalendarClock, LoaderCircle, Lock, LockOpen, Pencil, RotateCcw, Trash2, X } from "lucide-react";
import { eventStateAction, postponeEventAction } from "@/lib/actions/events";
import { formatKsh } from "@/lib/format";
import { buttonDanger, buttonPrimary, buttonQuiet } from "@/components/cards/card";
import { inputClass } from "@/components/forms/controls";
import { cn } from "@/lib/utils";

type Props = {
  id: number;
  name: string;
  closed: boolean;
  state: "active" | "postponed" | "cancelled";
  hasMoney: boolean;
  editable: boolean;
  closePreview: { kittyBefore: number; kittyAfter: number; result: number };
  collected: number;
  spent: number;
};

/** What can be done to an event, each asked for in plain words before it happens. */
export function EventActions(p: Props) {
  const router = useRouter();
  const [open, setOpen] = useState<null | "postpone" | "cancel" | "delete" | "close">(null);
  const [date, setDate] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  function run(fn: () => Promise<{ ok: true } | { ok: false; error: string }>, after?: () => void) {
    setError(null);
    start(async () => {
      const r = await fn();
      if (!r.ok) return setError(r.error);
      setOpen(null);
      after?.();
    });
  }
  const spin = pending && <LoaderCircle className="size-4 animate-spin" />;

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap gap-2">
        {p.closed ? (
          <button type="button" className={buttonQuiet} disabled={pending} onClick={() => run(() => eventStateAction({ id: p.id, to: "reopen" }))}>
            <LockOpen className="size-4" /> Reopen
          </button>
        ) : p.state === "cancelled" ? (
          <button type="button" className={buttonQuiet} disabled={pending} onClick={() => run(() => eventStateAction({ id: p.id, to: "restore" }))}>
            <RotateCcw className="size-4" /> Restore
          </button>
        ) : (
          <>
            <button type="button" className={buttonPrimary} onClick={() => setOpen(open === "close" ? null : "close")}>
              <Lock className="size-4" /> Close event
            </button>
            {p.editable && (
              <Link href={`/events/${p.id}/edit`} className={buttonQuiet}>
                <Pencil className="size-4" /> Edit
              </Link>
            )}
            {p.editable && (
              <button type="button" className={buttonQuiet} onClick={() => setOpen(open === "postpone" ? null : "postpone")}>
                <CalendarClock className="size-4" /> Postpone
              </button>
            )}
            {p.state === "postponed" && (
              <button type="button" className={buttonQuiet} disabled={pending} onClick={() => run(() => eventStateAction({ id: p.id, to: "restore" }))}>
                <RotateCcw className="size-4" /> Not postponed
              </button>
            )}
            {p.editable && !p.hasMoney && (
              <button type="button" className={buttonQuiet} onClick={() => setOpen(open === "cancel" ? null : "cancel")}>
                <X className="size-4" /> Cancel event
              </button>
            )}
          </>
        )}
        {p.editable && !p.hasMoney && (
          <button type="button" className={cn(buttonQuiet, "text-money-out")} onClick={() => setOpen(open === "delete" ? null : "delete")}>
            <Trash2 className="size-4" /> Delete
          </button>
        )}
      </div>

      {open && (
        <div className="flex flex-col gap-3 rounded-(--radius-card) bg-secondary p-(--space-card) ring-1 ring-border">
          {open === "close" && (
            <>
              <p className="text-sm font-semibold">Close {p.name}?</p>
              <p className="text-sm text-muted-foreground">
                {p.closePreview.result >= 0 ? "What's left goes to the kitty." : "Spending was more than collected: the kitty covered the gap."} The money never left the line, so nothing moves: Hazina records the result.
              </p>
              <dl className="grid max-w-sm grid-cols-[1fr_auto] gap-x-6 gap-y-1 text-sm tabular">
                <dt className="text-muted-foreground">Kitty before</dt>
                <dd className="text-right">{formatKsh(p.closePreview.kittyBefore, { decimals: false })}</dd>
                <dt className="text-muted-foreground">+ Collected</dt>
                <dd className="text-right text-money-in">+{formatKsh(p.collected, { decimals: false })}</dd>
                <dt className="text-muted-foreground">− Spent</dt>
                <dd className="text-right text-money-out">−{formatKsh(p.spent, { decimals: false })}</dd>
                <dt className="border-t border-border pt-1 font-semibold">Kitty after</dt>
                <dd className="border-t border-border pt-1 text-right font-semibold">
                  {formatKsh(p.closePreview.kittyAfter, { decimals: false })} ({formatKsh(p.closePreview.result, { decimals: false, sign: true })})
                </dd>
              </dl>
              <p className="text-xs text-muted-foreground">After closing, no more money can be recorded against it (you can reopen it).</p>
              <div className="flex gap-2">
                <button type="button" className={buttonPrimary} disabled={pending} onClick={() => run(() => eventStateAction({ id: p.id, to: "close" }))}>
                  {spin} Close it
                </button>
                <button type="button" className={buttonQuiet} onClick={() => setOpen(null)}>
                  Not now
                </button>
              </div>
            </>
          )}
          {open === "postpone" && (
            <>
              <label htmlFor="new-date" className="text-sm font-semibold">
                New date
              </label>
              <input id="new-date" type="date" value={date} onChange={(e) => setDate(e.target.value)} className={cn(inputClass, "max-w-xs")} />
              <div className="flex gap-2">
                <button type="button" className={buttonPrimary} disabled={pending || !date} onClick={() => run(() => postponeEventAction(p.id, { eventDate: date }))}>
                  {spin} Postpone
                </button>
                <button type="button" className={buttonQuiet} onClick={() => setOpen(null)}>
                  Not now
                </button>
              </div>
            </>
          )}
          {open === "cancel" && (
            <>
              <p className="text-sm">Cancel {p.name}? It moves to Past with a Cancelled badge; you can restore it.</p>
              <div className="flex gap-2">
                <button type="button" className={buttonDanger} disabled={pending} onClick={() => run(() => eventStateAction({ id: p.id, to: "cancel" }))}>
                  {spin} Cancel event
                </button>
                <button type="button" className={buttonQuiet} onClick={() => setOpen(null)}>
                  Keep it
                </button>
              </div>
            </>
          )}
          {open === "delete" && (
            <>
              <p className="text-sm">Delete {p.name}? Only for an event added by mistake. This can&apos;t be undone.</p>
              <div className="flex gap-2">
                <button type="button" className={buttonDanger} disabled={pending} onClick={() => run(() => eventStateAction({ id: p.id, to: "delete" }), () => router.push("/events"))}>
                  {spin} Delete
                </button>
                <button type="button" className={buttonQuiet} onClick={() => setOpen(null)}>
                  Keep it
                </button>
              </div>
            </>
          )}
        </div>
      )}
      {error && (
        <p className="rounded-(--radius-inner) bg-destructive/10 px-3.5 py-3 text-sm text-destructive" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
