"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Check, LoaderCircle } from "lucide-react";
import { cn } from "@/lib/utils";
import { formatKsh } from "@/lib/format";
import { addCashDeposit } from "@/lib/entries/actions";
import type { CashEntry } from "@/lib/data/entries";
import { cardClass, inputClass, primaryButton, toCents, toKshInput } from "@/components/forms/styles";

/** Link a cash deposit on the group line to the cash entries it covers (requirements §4.4). */
export function DepositForm({
  entries,
  when,
  now,
  prefill = {},
}: {
  entries: CashEntry[];
  when: Record<number, string>;
  now: string;
  /** From a pasted deposit SMS: receipt, amount (cents), "YYYY-MM-DDTHH:mm", balance after. */
  prefill?: { receipt?: string; amount?: number; at?: string; balance?: number };
}) {
  const fromSms = Boolean(prefill.receipt || prefill.amount);
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [picked, setPicked] = useState<number[]>(entries.map((e) => e.id));
  const covered = entries.filter((e) => picked.includes(e.id)).reduce((s, e) => s + e.amount, 0);
  const [amount, setAmount] = useState(prefill.amount ? toKshInput(prefill.amount) : covered ? toKshInput(covered) : "");
  // An amount from the SMS is what was really deposited: don't overwrite it when ticking entries.
  const [amountTouched, setAmountTouched] = useState(Boolean(prefill.amount));
  const [date, setDate] = useState((prefill.at ?? now).slice(0, 10));
  const [time, setTime] = useState((prefill.at ?? now).slice(11, 16));
  const [receipt, setReceipt] = useState(prefill.receipt ?? "");
  const [error, setError] = useState<{ field?: string; message: string } | null>(null);

  const toggle = (id: number) => {
    const next = picked.includes(id) ? picked.filter((p) => p !== id) : [...picked, id];
    setPicked(next);
    if (!amountTouched) {
      const sum = entries.filter((e) => next.includes(e.id)).reduce((s, e) => s + e.amount, 0);
      setAmount(sum ? toKshInput(sum) : "");
    }
  };
  const difference = toCents(amount) - covered;

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    startTransition(async () => {
      const result = await addCashDeposit({ occurredAt: `${date}T${time}`, receipt: receipt || null, amount: toCents(amount), cashTransactionIds: picked, note: null, fromSms, balanceAfter: prefill.balance ?? null });
      if (!result.ok) {
        setError({ field: result.field, message: result.error });
        toast.error(result.error);
        return;
      }
      toast.success(`Deposit saved · ${formatKsh(toCents(amount), { decimals: false })} moved from cash to the group wallet`);
      router.push("/");
    });
  };

  if (!entries.length)
    return <p className={cn(cardClass, "text-sm text-muted-foreground")}>No cash waiting to be deposited. Cash you record under Add entry shows here until it&apos;s deposited.</p>;

  return (
    <form onSubmit={submit} className="flex flex-col gap-(--space-grid)" noValidate>
      <section className={cardClass}>
        <fieldset className="flex flex-col gap-2">
          <legend className="mb-2 text-sm font-medium">Cash this deposit covers</legend>
          <ul role="group" aria-label="Cash entries" className="flex flex-col gap-px overflow-hidden rounded-(--radius-inner) bg-border ring-1 ring-border">
            {entries.map((c) => {
              const on = picked.includes(c.id);
              return (
                <li key={c.id}>
                  <button type="button" role="checkbox" aria-checked={on} onClick={() => toggle(c.id)} className={cn("flex w-full items-center gap-3 bg-card px-3.5 py-3 text-left transition-colors hover:bg-accent", on && "bg-primary/10")}>
                    <span className={cn("grid size-5 shrink-0 place-items-center rounded-md ring-1", on ? "bg-primary text-primary-foreground ring-primary" : "ring-border")}>{on && <Check className="size-3.5" />}</span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-medium">{c.from}</span>
                      <span className="block truncate text-xs text-muted-foreground">{when[c.id]}{c.note ? ` · ${c.note}` : ""}{c.sorted ? "" : " · not sorted yet"}</span>
                    </span>
                    <span className="shrink-0 text-sm font-semibold tabular">{formatKsh(c.amount, { decimals: false })}</span>
                  </button>
                </li>
              );
            })}
          </ul>
          {error?.field === "cashTransactionIds" && <p className="text-sm text-destructive" role="alert">{error.message}</p>}
        </fieldset>

        <div className="flex flex-col gap-2">
          <label htmlFor="amount" className="text-sm font-medium">Amount deposited</label>
          <div className="flex h-14 items-center gap-2 rounded-(--radius-inner) px-4 ring-1 ring-border focus-within:ring-2 focus-within:ring-ring">
            <span className="text-muted-foreground">Ksh</span>
            <input id="amount" inputMode="decimal" value={amount} onChange={(e) => { setAmountTouched(true); setAmount(e.target.value.replace(/[^\d.]/g, "")); }} placeholder="0" aria-invalid={error?.field === "amount" || undefined} className="w-full min-w-0 bg-transparent text-2xl font-semibold tracking-tight outline-none placeholder:text-muted-foreground" />
          </div>
          {error?.field === "amount" ? (
            <p className="text-sm text-destructive" role="alert">{error.message}</p>
          ) : (
            <p className={cn("text-sm", difference ? "text-destructive" : "text-muted-foreground")} aria-live="polite">
              Cash recorded {formatKsh(covered, { decimals: false })}
              {difference === 0 ? " · matches" : difference > 0 ? ` · ${formatKsh(difference, { decimals: false })} more deposited than recorded` : ` · ${formatKsh(-difference, { decimals: false })} less deposited than recorded`}
            </p>
          )}
        </div>

        <div className="grid gap-4 sm:grid-cols-3">
          <div className="flex flex-col gap-2 sm:col-span-3">
            <label htmlFor="receipt" className="text-sm font-medium">M-PESA receipt</label>
            <input id="receipt" required value={receipt} onChange={(e) => setReceipt(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 10))} placeholder="TLC4H2X9QZ" autoComplete="off" spellCheck={false} aria-invalid={error?.field === "receipt" || undefined} className={cn(inputClass, "font-mono tracking-wider")} />
            {error?.field === "receipt" && <p className="text-sm text-destructive" role="alert">{error.message}</p>}
          </div>
          <div className="flex flex-col gap-2">
            <label htmlFor="date" className="text-sm font-medium">Date</label>
            <input id="date" type="date" value={date} max={now.slice(0, 10)} onChange={(e) => setDate(e.target.value)} className={inputClass} />
          </div>
          <div className="flex flex-col gap-2">
            <label htmlFor="time" className="text-sm font-medium">Time <span className="font-normal text-muted-foreground">(EAT)</span></label>
            <input id="time" type="time" value={time} onChange={(e) => setTime(e.target.value)} className={inputClass} />
          </div>
        </div>
        {error?.field === "occurredAt" && <p className="text-sm text-destructive" role="alert">{error.message}</p>}
        {error && !error.field && <p className="text-sm text-destructive" role="alert">{error.message}</p>}

        <button type="submit" disabled={pending || !picked.length} className={primaryButton}>
          {pending && <LoaderCircle className="size-4 animate-spin" />} Save deposit
        </button>
        <p className="-mt-2 text-center text-xs text-muted-foreground">A transfer from cash on hand to the group wallet, never new income.</p>
      </section>
    </form>
  );
}
