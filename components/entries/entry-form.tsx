"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { ArrowDownLeft, ArrowUpRight, ClipboardPaste, LoaderCircle, Sparkles } from "lucide-react";
import { cn } from "@/lib/utils";
import { formatKsh } from "@/lib/format";
import { parseMpesaSms, type ParsedSms } from "@/lib/mpesa/sms";
import { addEntry } from "@/lib/entries/actions";

type Options = {
  categories: { slug: string; name: string }[];
  activities: { id: number; name: string; status: "open" | "closed" }[];
};

type Direction = "in" | "out";
type Account = "general" | "till" | "cash";

const ACCOUNTS: { value: Account; label: string; in: boolean; out: boolean }[] = [
  { value: "general", label: "General line", in: true, out: true },
  { value: "till", label: "Sales Till", in: true, out: false },
  { value: "cash", label: "Cash", in: true, out: true },
];

const FIELD_LABELS: Record<keyof ParsedSms, string> = {
  receipt: "receipt",
  direction: "money in or out",
  amount: "amount",
  party: "name",
  phone: "phone",
  occurredAt: "date and time",
  fee: "charge",
};

const toCents = (ksh: string) => Math.round(Number(ksh.replace(/[^\d.]/g, "") || 0) * 100);
const toKsh = (cents: number) => String(cents / 100);

export function EntryForm({ options, now }: { options: Options; now: string }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  const [sms, setSms] = useState("");
  const [filled, setFilled] = useState<string[]>([]);
  const [direction, setDirection] = useState<Direction>("in");
  const [account, setAccount] = useState<Account>("general");
  const [amount, setAmount] = useState("");
  const [date, setDate] = useState(now.slice(0, 10));
  const [time, setTime] = useState(now.slice(11, 16));
  const [receipt, setReceipt] = useState("");
  const [party, setParty] = useState("");
  const [phone, setPhone] = useState("");
  const [category, setCategory] = useState<string>("");
  const [activityId, setActivityId] = useState<string>("");
  const [fee, setFee] = useState("");
  const [note, setNote] = useState("");
  const [error, setError] = useState<{ field?: string; message: string } | null>(null);

  const isCash = account === "cash";
  const charges = direction === "out" && !isCash;

  const readSms = (text: string) => {
    setSms(text);
    const p = parseMpesaSms(text);
    const got = (Object.keys(p) as (keyof ParsedSms)[]).filter((k) => p[k] !== undefined);
    setFilled(got.map((k) => FIELD_LABELS[k]));
    if (!got.length) return;
    if (p.direction) {
      setDirection(p.direction);
      if (account === "cash" || (p.direction === "out" && account === "till")) setAccount("general");
    } else if (account === "cash") setAccount("general");
    if (p.receipt) setReceipt(p.receipt);
    if (p.amount) setAmount(toKsh(p.amount));
    if (p.party) setParty(p.party);
    if (p.phone) setPhone(p.phone);
    if (p.occurredAt) {
      setDate(p.occurredAt.slice(0, 10));
      setTime(p.occurredAt.slice(11, 16));
    }
    if (p.fee !== undefined) setFee(p.fee ? toKsh(p.fee) : "");
    setError(null);
  };

  const switchDirection = (d: Direction) => {
    setDirection(d);
    if (d === "out" && account === "till") setAccount("general");
    setError(null);
  };

  const reset = () => {
    setSms("");
    setFilled([]);
    setAmount("");
    setReceipt("");
    setParty("");
    setPhone("");
    setCategory("");
    setActivityId("");
    setFee("");
    setNote("");
    setError(null);
  };

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    startTransition(async () => {
      const result = await addEntry({
        direction,
        account,
        amount: toCents(amount),
        occurredAt: `${date}T${time}`,
        receipt: isCash ? null : receipt,
        party,
        phone: direction === "in" && phone ? phone : null,
        category: direction === "out" ? ((category || null) as never) : null,
        activityId: direction === "out" && category === "activity-costs" && activityId ? Number(activityId) : null,
        fee: charges && fee ? toCents(fee) : null,
        note: note || null,
      });
      if (!result.ok) {
        setError({ field: result.field, message: result.error });
        toast.error(result.error);
        return;
      }
      if (result.direction === "in") {
        toast.success("Saved. Now pick who it's for.");
        router.push(`/collections?payment=${result.paymentId}`);
      } else {
        toast.success(`Expense saved · ${formatKsh(toCents(amount), { decimals: false })} to ${party}`);
        reset();
      }
    });
  };

  const fieldError = (name: string) =>
    error?.field === name ? <p className="text-sm text-destructive" role="alert">{error.message}</p> : null;

  const inputClass =
    "h-11 w-full rounded-(--radius-inner) bg-transparent px-3.5 text-base ring-1 ring-border outline-none placeholder:text-muted-foreground focus-visible:ring-2 focus-visible:ring-ring aria-invalid:ring-destructive md:text-sm";
  const chip = (on: boolean) =>
    cn("flex h-10 items-center gap-1.5 rounded-full px-4 text-sm font-medium ring-1 transition-colors", on ? "bg-primary text-primary-foreground ring-primary" : "ring-border hover:bg-accent");

  return (
    <form onSubmit={submit} className="flex flex-col gap-(--space-grid)" noValidate>
      {/* Paste the SMS */}
      <section className="flex flex-col gap-2.5 rounded-(--radius-card) bg-card p-(--space-card) ring-1 ring-border">
        <label htmlFor="sms" className="flex items-center gap-2 text-sm font-medium">
          <ClipboardPaste className="size-4 text-muted-foreground" /> Paste the M-PESA message <span className="font-normal text-muted-foreground">(optional)</span>
        </label>
        <textarea
          id="sms"
          value={sms}
          onChange={(e) => readSms(e.target.value)}
          rows={3}
          placeholder="TLC4H2X9QZ Confirmed. You have received Ksh1,000.00 from …"
          className="w-full resize-y rounded-(--radius-inner) bg-transparent p-3.5 text-base ring-1 ring-border outline-none placeholder:text-muted-foreground focus-visible:ring-2 focus-visible:ring-ring md:text-sm"
        />
        {sms.trim() && (
          <p className="flex items-start gap-1.5 text-sm text-muted-foreground" aria-live="polite">
            <Sparkles className="mt-0.5 size-3.5 shrink-0" />
            {filled.length ? `Filled in the ${filled.join(", ")}. Check them below.` : "Couldn't read this message. Fill in the details below."}
          </p>
        )}
      </section>

      <section className="flex flex-col gap-5 rounded-(--radius-card) bg-card p-(--space-card) ring-1 ring-border">
        {/* Direction */}
        <div role="radiogroup" aria-label="Money in or out" className="grid grid-cols-2 gap-1 rounded-full bg-secondary p-1">
          {(["in", "out"] as const).map((d) => (
            <button
              key={d}
              type="button"
              role="radio"
              aria-checked={direction === d}
              onClick={() => switchDirection(d)}
              className={cn(
                "flex h-10 items-center justify-center gap-1.5 rounded-full text-sm font-medium transition-colors",
                direction === d ? "bg-card text-foreground shadow-sm ring-1 ring-border" : "text-muted-foreground hover:text-foreground",
              )}
            >
              {d === "in" ? <ArrowDownLeft className="size-4" /> : <ArrowUpRight className="size-4" />}
              {d === "in" ? "Money in" : "Money out"}
            </button>
          ))}
        </div>

        {/* Account */}
        <fieldset className="flex flex-col gap-2">
          <legend className="mb-2 text-sm font-medium">{direction === "in" ? "Received on" : "Paid from"}</legend>
          <div className="flex flex-wrap gap-2">
            {ACCOUNTS.filter((a) => a[direction]).map((a) => (
              <button key={a.value} type="button" aria-pressed={account === a.value} onClick={() => setAccount(a.value)} className={chip(account === a.value)}>
                {a.label}
              </button>
            ))}
          </div>
          {fieldError("account")}
        </fieldset>

        {/* Amount */}
        <div className="flex flex-col gap-2">
          <label htmlFor="amount" className="text-sm font-medium">Amount</label>
          <div className="flex h-14 items-center gap-2 rounded-(--radius-inner) px-4 ring-1 ring-border focus-within:ring-2 focus-within:ring-ring">
            <span className="text-muted-foreground">Ksh</span>
            <input
              id="amount"
              inputMode="decimal"
              value={amount}
              onChange={(e) => setAmount(e.target.value.replace(/[^\d.]/g, ""))}
              placeholder="0"
              aria-invalid={error?.field === "amount" || undefined}
              className="w-full min-w-0 bg-transparent text-2xl font-semibold tracking-tight outline-none placeholder:text-muted-foreground"
            />
          </div>
          {fieldError("amount")}
        </div>

        {/* Receipt + when */}
        <div className="grid gap-4 sm:grid-cols-2">
          {!isCash && (
            <div className="flex flex-col gap-2 sm:col-span-2">
              <label htmlFor="receipt" className="text-sm font-medium">M-PESA receipt</label>
              <input
                id="receipt"
                value={receipt}
                onChange={(e) => setReceipt(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 10))}
                placeholder="TLC4H2X9QZ"
                autoCapitalize="characters"
                autoComplete="off"
                spellCheck={false}
                aria-invalid={error?.field === "receipt" || undefined}
                className={cn(inputClass, "font-mono tracking-wider")}
              />
              {fieldError("receipt") ?? <p className="text-xs text-muted-foreground">The 10-character code at the start of the SMS. It stops the same payment being recorded twice.</p>}
            </div>
          )}
          <div className="flex flex-col gap-2">
            <label htmlFor="date" className="text-sm font-medium">Date</label>
            <input id="date" type="date" value={date} max={now.slice(0, 10)} onChange={(e) => setDate(e.target.value)} aria-invalid={error?.field === "occurredAt" || undefined} className={inputClass} />
          </div>
          <div className="flex flex-col gap-2">
            <label htmlFor="time" className="text-sm font-medium">Time <span className="font-normal text-muted-foreground">(EAT)</span></label>
            <input id="time" type="time" value={time} onChange={(e) => setTime(e.target.value)} aria-invalid={error?.field === "occurredAt" || undefined} className={inputClass} />
          </div>
          {error?.field === "occurredAt" && <div className="sm:col-span-2">{fieldError("occurredAt")}</div>}
        </div>

        {direction === "in" ? (
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="flex flex-col gap-2">
              <label htmlFor="party" className="text-sm font-medium">From</label>
              <input id="party" value={party} onChange={(e) => setParty(e.target.value)} placeholder="Name as on M-PESA, or who gave the cash" autoComplete="off" aria-invalid={error?.field === "party" || undefined} className={inputClass} />
              {fieldError("party")}
            </div>
            <div className="flex flex-col gap-2">
              <label htmlFor="phone" className="text-sm font-medium">Phone <span className="font-normal text-muted-foreground">(optional)</span></label>
              <input id="phone" value={phone} onChange={(e) => setPhone(e.target.value)} inputMode="tel" placeholder="0742 123 520" autoComplete="off" className={inputClass} />
              <p className="text-xs text-muted-foreground">Stored as 0742***520, like M-PESA statements. Helps tell same-name payers apart.</p>
            </div>
          </div>
        ) : (
          <>
            <div className="flex flex-col gap-2">
              <label htmlFor="party" className="text-sm font-medium">Paid to</label>
              <input id="party" value={party} onChange={(e) => setParty(e.target.value)} placeholder="Shop, transporter or person" autoComplete="off" aria-invalid={error?.field === "party" || undefined} className={inputClass} />
              {fieldError("party")}
            </div>
            <fieldset className="flex flex-col gap-2">
              <legend className="mb-2 text-sm font-medium">Spent on</legend>
              <div className="flex flex-wrap gap-2">
                {options.categories.map((c) => (
                  <button key={c.slug} type="button" aria-pressed={category === c.slug} onClick={() => setCategory(c.slug)} className={chip(category === c.slug)}>
                    {c.name}
                  </button>
                ))}
              </div>
              {fieldError("category")}
            </fieldset>
            {category === "activity-costs" && (
              <div className="flex flex-col gap-2">
                <label htmlFor="activity" className="text-sm font-medium">Activity <span className="font-normal text-muted-foreground">(optional)</span></label>
                <select id="activity" value={activityId} onChange={(e) => setActivityId(e.target.value)} className={inputClass}>
                  <option value="">Not for a specific activity</option>
                  {options.activities.map((a) => (
                    <option key={a.id} value={a.id}>{a.name}{a.status === "closed" ? " (closed)" : ""}</option>
                  ))}
                </select>
              </div>
            )}
            {charges && (
              <div className="flex flex-col gap-2">
                <label htmlFor="fee" className="text-sm font-medium">M-PESA charge <span className="font-normal text-muted-foreground">(“Transaction cost” in the SMS)</span></label>
                <div className="flex h-11 items-center gap-2 rounded-(--radius-inner) px-3.5 ring-1 ring-border focus-within:ring-2 focus-within:ring-ring sm:max-w-48">
                  <span className="text-sm text-muted-foreground">Ksh</span>
                  <input id="fee" inputMode="decimal" value={fee} onChange={(e) => setFee(e.target.value.replace(/[^\d.]/g, ""))} placeholder="0" className="w-full min-w-0 bg-transparent text-base outline-none md:text-sm" />
                </div>
                <p className="text-xs text-muted-foreground">Recorded as an M-PESA fees expense, so the monthly report shows what charges cost.</p>
              </div>
            )}
          </>
        )}

        <div className="flex flex-col gap-2">
          <label htmlFor="note" className="text-sm font-medium">Note <span className="font-normal text-muted-foreground">(optional)</span></label>
          <input id="note" value={note} onChange={(e) => setNote(e.target.value)} placeholder={direction === "in" ? "e.g. Paid at Sunday service" : "e.g. Sodas and bread for the Christmas party"} className={inputClass} />
        </div>

        {error && !error.field && <p className="text-sm text-destructive" role="alert">{error.message}</p>}

        <button
          type="submit"
          disabled={pending}
          className="flex h-12 items-center justify-center gap-2 rounded-full bg-primary text-sm font-medium text-primary-foreground transition-opacity disabled:opacity-50"
        >
          {pending && <LoaderCircle className="size-4 animate-spin" />}
          {direction === "in" ? "Save and sort" : "Save expense"}
        </button>
        {direction === "in" && (
          <p className="-mt-2 text-center text-xs text-muted-foreground">Next you&apos;ll pick who it&apos;s for, with the usual suggestions.</p>
        )}
      </section>
    </form>
  );
}
