"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";
import { AlertTriangle, CheckCircle2, LoaderCircle, MessageSquareText } from "lucide-react";
import { cn } from "@/lib/utils";
import { formatKsh } from "@/lib/format";
import { addBalanceCheck, explainCheck } from "@/lib/balance/actions";
import type { BalanceCheckView } from "@/lib/services/balance";
import { cardClass, chip, inputClass, primaryButton, secondaryButton, toCents } from "@/components/forms/styles";

type Account = "wallet" | "cash";

const ACCOUNTS: { value: Account; label: string; hint: string }[] = [
  { value: "wallet", label: "M-PESA balance", hint: "From the M-PESA app, or “New M-PESA balance is …” in the last SMS." },
  { value: "cash", label: "Cash count", hint: "Count the cash on hand that hasn't been deposited yet." },
];

/** Requirements §10.1c: type the real balance; Hazina compares it with its own figure. */
export function BalanceCheckForm({ now, hazina }: { now: string; hazina: Record<Account, number> }) {
  const [pending, startTransition] = useTransition();
  const [account, setAccount] = useState<Account>("wallet");
  const [amount, setAmount] = useState("");
  const [date, setDate] = useState(now.slice(0, 10));
  const [time, setTime] = useState(now.slice(11, 16));
  const [note, setNote] = useState("");
  const [error, setError] = useState<{ field?: string; message: string } | null>(null);
  const [outcome, setOutcome] = useState<{ difference: number; message: string | null } | null>(null);

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!amount.trim()) return setError({ field: "actualBalance", message: "Enter the balance." });
    startTransition(async () => {
      const r = await addBalanceCheck({ account, checkedAt: `${date}T${time}`, actualBalance: toCents(amount), note: note || null });
      if (!r.ok) {
        setError({ field: r.field, message: r.error });
        toast.error(r.error);
        return;
      }
      setError(null);
      setOutcome({ difference: r.difference, message: r.message });
      if (r.difference === 0) toast.success("Balanced: the real balance matches Hazina.");
      else toast.warning("Saved, with a difference to find.");
      setAmount("");
      setNote("");
    });
  };

  return (
    <form onSubmit={submit} className={cardClass} noValidate>
      <div role="radiogroup" aria-label="What you're checking" className="flex flex-wrap gap-2">
        {ACCOUNTS.map((a) => (
          <button key={a.value} type="button" role="radio" aria-checked={account === a.value} onClick={() => { setAccount(a.value); setOutcome(null); }} className={chip(account === a.value)}>
            {a.label}
          </button>
        ))}
      </div>

      <div className="flex flex-col gap-2">
        <label htmlFor="balance" className="text-sm font-medium">{account === "wallet" ? "Real M-PESA balance" : "Cash counted"}</label>
        <div className="flex h-14 items-center gap-2 rounded-(--radius-inner) px-4 ring-1 ring-border focus-within:ring-2 focus-within:ring-ring">
          <span className="text-muted-foreground">Ksh</span>
          <input
            id="balance"
            inputMode="decimal"
            value={amount}
            onChange={(e) => { setAmount(e.target.value.replace(/[^\d.]/g, "")); setOutcome(null); }}
            placeholder="0.00"
            aria-invalid={error?.field === "actualBalance" || undefined}
            className="w-full min-w-0 bg-transparent text-2xl font-semibold tracking-tight outline-none placeholder:text-muted-foreground"
          />
        </div>
        {error?.field === "actualBalance" ? (
          <p className="text-sm text-destructive" role="alert">{error.message}</p>
        ) : (
          <p className="text-xs text-muted-foreground">{ACCOUNTS.find((a) => a.value === account)!.hint} Hazina has {formatKsh(hazina[account])} right now.</p>
        )}
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="flex flex-col gap-2">
          <label htmlFor="date" className="text-sm font-medium">Balance as of</label>
          <input id="date" type="date" value={date} max={now.slice(0, 10)} onChange={(e) => setDate(e.target.value)} className={inputClass} />
        </div>
        <div className="flex flex-col gap-2">
          <label htmlFor="time" className="text-sm font-medium">Time <span className="font-normal text-muted-foreground">(EAT)</span></label>
          <input id="time" type="time" value={time} onChange={(e) => setTime(e.target.value)} className={inputClass} />
        </div>
      </div>
      {error?.field === "checkedAt" && <p className="text-sm text-destructive" role="alert">{error.message}</p>}
      <p className="-mt-2 text-xs text-muted-foreground">Use the time of the SMS or of the app screen the balance came from: Hazina compares it with everything recorded up to then.</p>

      <div className="flex flex-col gap-2">
        <label htmlFor="note" className="text-sm font-medium">Note <span className="font-normal text-muted-foreground">(optional)</span></label>
        <input id="note" value={note} onChange={(e) => setNote(e.target.value)} placeholder="e.g. Month-end check for the leaders' meeting" className={inputClass} />
      </div>

      {outcome && <Outcome difference={outcome.difference} message={outcome.message} />}
      {error && !error.field && <p className="text-sm text-destructive" role="alert">{error.message}</p>}

      <button type="submit" disabled={pending} className={primaryButton}>
        {pending && <LoaderCircle className="size-4 animate-spin" />} Check balance
      </button>
    </form>
  );
}

function Outcome({ difference, message }: { difference: number; message: string | null }) {
  return difference === 0 ? (
    <p className="flex items-center gap-2 rounded-(--radius-inner) bg-success/10 p-3 text-sm" aria-live="polite">
      <CheckCircle2 className="size-4 shrink-0 text-success" /> Balanced: the real balance matches Hazina.
    </p>
  ) : (
    <p role="alert" className="flex items-start gap-2 rounded-(--radius-inner) bg-destructive/10 p-3 text-sm text-destructive">
      <AlertTriangle className="mt-0.5 size-4 shrink-0" /> {message}
    </p>
  );
}

const STATUS = {
  balanced: { label: "Balanced", className: "bg-success/15 text-success" },
  difference: { label: "Difference", className: "bg-destructive/15 text-destructive" },
  explained: { label: "Explained", className: "bg-secondary text-muted-foreground" },
} as const;

/** Earlier checks. The status is worked out again from today's records, so recording the missing entry clears it. */
export function BalanceHistory({ checks, when }: { checks: BalanceCheckView[]; when: Record<number, string> }) {
  if (!checks.length) return <p className={cn(cardClass, "text-sm text-muted-foreground")}>No balance checks yet. Do one at each month end, before the leaders&apos; meeting.</p>;
  return (
    <section className={cn(cardClass, "gap-3")}>
      <h2 className="text-sm font-medium">Earlier checks</h2>
      <ul className="flex flex-col gap-px overflow-hidden rounded-(--radius-inner) bg-border ring-1 ring-border">
        {checks.map((c) => (
          <CheckRow key={c.id} c={c} when={when[c.id] ?? ""} />
        ))}
      </ul>
    </section>
  );
}

function CheckRow({ c, when }: { c: BalanceCheckView; when: string }) {
  const [pending, startTransition] = useTransition();
  const [explaining, setExplaining] = useState(false);
  const [note, setNote] = useState("");
  const save = () =>
    startTransition(async () => {
      const r = await explainCheck(c.id, note);
      if (!r.ok) return void toast.error(r.error);
      toast.success("Explanation saved.");
      setExplaining(false);
    });
  return (
    <li className="flex flex-col gap-2 bg-card px-3.5 py-3">
      <div className="flex items-center gap-3">
        <span className="min-w-0 flex-1">
          <span className="block text-sm font-medium">{c.account === "wallet" ? "M-PESA balance" : "Cash count"} · {formatKsh(c.actualBalance)}</span>
          <span className="block text-xs text-muted-foreground">{when} · Hazina {formatKsh(c.nowCalculated)}</span>
        </span>
        <span className={cn("shrink-0 rounded-full px-2.5 py-1 text-xs font-medium", STATUS[c.status].className)}>{STATUS[c.status].label}</span>
      </div>
      {c.status !== "balanced" && c.message && <p className={cn("text-xs", c.status === "difference" ? "text-destructive" : "text-muted-foreground")}>{c.message}</p>}
      {c.note && <p className="flex items-start gap-1.5 text-xs text-muted-foreground"><MessageSquareText className="mt-0.5 size-3.5 shrink-0" /> {c.note}</p>}
      {c.status === "difference" &&
        (explaining ? (
          <div className="flex flex-col gap-2 sm:flex-row">
            <input value={note} onChange={(e) => setNote(e.target.value)} placeholder="What explains it? e.g. Ksh 57 fee charged by the agent" aria-label="Explanation" className={inputClass} />
            <button type="button" disabled={pending} onClick={save} className={secondaryButton}>
              {pending && <LoaderCircle className="size-4 animate-spin" />} Save
            </button>
          </div>
        ) : (
          <p className="text-xs text-muted-foreground">
            Record the missing entry (dated before this check) and this clears itself, or{" "}
            <button type="button" onClick={() => setExplaining(true)} className="font-medium text-primary underline-offset-4 hover:underline">
              write down why
            </button>
            .
          </p>
        ))}
    </li>
  );
}
