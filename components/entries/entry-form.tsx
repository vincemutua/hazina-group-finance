"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { ArrowDownLeft, ArrowUpRight, ClipboardPaste, LoaderCircle, Sparkles } from "lucide-react";
import { cn } from "@/lib/utils";
import { formatKsh } from "@/lib/format";
import { parseMpesaSms, type ParsedSms } from "@/lib/mpesa/sms";
import { addExpense, addPayment } from "@/lib/entries/actions";
import type { EntryOptions } from "@/lib/data/entries";
import type { Channel, KittyExpense } from "@/lib/services/expenses";
import type { PaymentSource } from "@/lib/services/payments";

type Direction = "in" | "out";

const SOURCES: { value: PaymentSource; label: string }[] = [
  { value: "mpesa", label: "M-PESA" },
  { value: "cash", label: "Cash" },
  { value: "bank", label: "Church (bank transfer)" },
];

const CHANNELS: { value: Channel; label: string; numberLabel: string }[] = [
  { value: "send_money", label: "Send Money", numberLabel: "Phone" },
  { value: "pochi", label: "Pochi", numberLabel: "Pochi number" },
  { value: "paybill", label: "Paybill", numberLabel: "Paybill number" },
  { value: "buy_goods", label: "Buy Goods", numberLabel: "Till number" },
  { value: "cash", label: "Cash", numberLabel: "Phone" },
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

export function EntryForm({ options, now }: { options: EntryOptions; now: string }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  const [sms, setSms] = useState("");
  const [filled, setFilled] = useState<string[]>([]);
  const [direction, setDirection] = useState<Direction>("in");
  const [source, setSource] = useState<PaymentSource>("mpesa");
  const [channel, setChannel] = useState<Channel>("send_money");
  const [amount, setAmount] = useState("");
  const [date, setDate] = useState(now.slice(0, 10));
  const [time, setTime] = useState(now.slice(11, 16));
  const [receipt, setReceipt] = useState("");
  const [party, setParty] = useState("");
  const [phone, setPhone] = useState("");
  // Where the money goes: "a:<id>" for an activity, "kitty" for the kitty.
  const [target, setTarget] = useState<string>("");
  const [serviceId, setServiceId] = useState<string>("");
  const [kittyCategory, setKittyCategory] = useState<KittyExpense | "">("");
  const [fee, setFee] = useState("");
  const [note, setNote] = useState("");
  const [error, setError] = useState<{ field?: string; message: string } | null>(null);

  const isCash = direction === "in" ? source === "cash" : channel === "cash";
  const church = direction === "in" && source === "bank";
  const activity = target.startsWith("a:") ? options.activities.find((a) => a.id === Number(target.slice(2))) : undefined;

  const readSms = (text: string) => {
    setSms(text);
    const p = parseMpesaSms(text);
    const got = (Object.keys(p) as (keyof ParsedSms)[]).filter((k) => p[k] !== undefined);
    setFilled(got.map((k) => FIELD_LABELS[k]));
    if (!got.length) return;
    if (p.direction) setDirection(p.direction);
    if (p.direction !== "out" && source === "cash") setSource("mpesa");
    if (p.direction === "out" && channel === "cash") setChannel("send_money");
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

  const reset = () => {
    setSms("");
    setFilled([]);
    setAmount("");
    setReceipt("");
    setParty("");
    setPhone("");
    setTarget("");
    setServiceId("");
    setKittyCategory("");
    setFee("");
    setNote("");
    setError(null);
  };

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const occurredAt = `${date}T${time}`;
    if ((direction === "out" || church) && !target) {
      setError({ field: "target", message: direction === "out" ? "Pick an activity, or the kitty." : "Pick what the church support is for." });
      return;
    }
    if (direction === "out" && target === "kitty" && !kittyCategory) {
      setError({ field: "kittyCategory", message: "Pick what it was spent on." });
      return;
    }
    startTransition(async () => {
      if (direction === "in") {
        const result = await addPayment({
          source,
          occurredAt,
          receipt: isCash ? null : receipt || null,
          payerName: party,
          phone: source === "mpesa" && phone ? phone : null,
          amount: toCents(amount),
          note: note || null,
          forActivityId: church && activity ? activity.id : null,
        });
        if (!result.ok) return fail(result);
        if (result.sorted) {
          toast.success(`Church support saved · ${formatKsh(toCents(amount), { decimals: false })}`);
          reset();
        } else {
          toast.success("Saved. Now pick who it's for.");
          router.push(`/transactions?payment=${result.transactionId}`);
        }
        return;
      }
      const result = await addExpense({
        channel,
        occurredAt,
        receipt: isCash ? null : receipt || null,
        payeeName: party,
        payeeNumber: phone || null,
        amount: toCents(amount),
        fee: !isCash && fee ? toCents(fee) : null,
        note: note || null,
        activityId: activity?.id ?? null,
        serviceId: activity && serviceId ? Number(serviceId) : null,
        kittyCategory: target === "kitty" && kittyCategory ? kittyCategory : null,
      });
      if (!result.ok) return fail(result);
      toast.success(`Expense saved · ${formatKsh(toCents(amount), { decimals: false })} to ${party}`);
      reset();
    });
  };

  const fail = (r: { error: string; field?: string }) => {
    setError({ field: r.field, message: r.error });
    toast.error(r.error);
  };

  const fieldError = (...names: string[]) =>
    error?.field && names.includes(error.field) ? <p className="text-sm text-destructive" role="alert">{error.message}</p> : null;

  const inputClass =
    "h-11 w-full rounded-(--radius-inner) bg-transparent px-3.5 text-base ring-1 ring-border outline-none placeholder:text-muted-foreground focus-visible:ring-2 focus-visible:ring-ring aria-invalid:ring-destructive md:text-sm";
  const chip = (on: boolean) =>
    cn("flex h-10 items-center gap-1.5 rounded-full px-4 text-sm font-medium ring-1 transition-colors", on ? "bg-primary text-primary-foreground ring-primary" : "ring-border hover:bg-accent");

  const targetPicker = (
    <fieldset className="flex flex-col gap-2">
      <legend className="mb-2 text-sm font-medium">{direction === "out" ? "Spent on" : "For"}</legend>
      <div className="flex flex-wrap gap-2">
        {options.activities.map((a) => (
          <button key={a.id} type="button" aria-pressed={target === `a:${a.id}`} onClick={() => { setTarget(`a:${a.id}`); setServiceId(""); }} className={chip(target === `a:${a.id}`)}>
            {a.name}
          </button>
        ))}
        <button type="button" aria-pressed={target === "kitty"} onClick={() => setTarget("kitty")} className={chip(target === "kitty")}>
          Kitty
        </button>
      </div>
      {fieldError("target", "activityId")}
      {direction === "out" && activity && activity.services.length > 0 && (
        <div className="mt-2 flex flex-col gap-2">
          <label htmlFor="service" className="text-sm font-medium">Budget line <span className="font-normal text-muted-foreground">(e.g. Transport)</span></label>
          <select id="service" value={serviceId} onChange={(e) => setServiceId(e.target.value)} className={inputClass}>
            <option value="">Not a budget line</option>
            {activity.services.map((s) => (
              <option key={s.id} value={s.id}>{s.name}</option>
            ))}
          </select>
        </div>
      )}
      {direction === "out" && target === "kitty" && (
        <div className="mt-2 flex flex-wrap gap-2">
          {options.kitty.map((c) => (
            <button key={c.slug} type="button" aria-pressed={kittyCategory === c.slug} onClick={() => setKittyCategory(c.slug)} className={chip(kittyCategory === c.slug)}>
              {c.name}
            </button>
          ))}
          {fieldError("kittyCategory")}
        </div>
      )}
    </fieldset>
  );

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
              onClick={() => {
                setDirection(d);
                setTarget("");
                setError(null);
              }}
              className={cn(
                "flex h-10 items-center justify-center gap-1.5 rounded-full text-sm font-medium transition-colors",
                direction === d ? "bg-card text-foreground shadow-sm ring-1 ring-border" : "text-muted-foreground hover:text-foreground",
              )}
            >
              {d === "in" ? <ArrowDownLeft className="size-4" /> : <ArrowUpRight className="size-4" />}
              {d === "in" ? "Record payment" : "Record expense"}
            </button>
          ))}
        </div>

        {/* Source / channel */}
        <fieldset className="flex flex-col gap-2">
          <legend className="mb-2 text-sm font-medium">{direction === "in" ? "Received by" : "Paid by"}</legend>
          <div className="flex flex-wrap gap-2">
            {direction === "in"
              ? SOURCES.map((s) => (
                  <button key={s.value} type="button" aria-pressed={source === s.value} onClick={() => { setSource(s.value); setTarget(""); }} className={chip(source === s.value)}>
                    {s.label}
                  </button>
                ))
              : CHANNELS.map((c) => (
                  <button key={c.value} type="button" aria-pressed={channel === c.value} onClick={() => setChannel(c.value)} className={chip(channel === c.value)}>
                    {c.label}
                  </button>
                ))}
          </div>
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
              <label htmlFor="receipt" className="text-sm font-medium">M-PESA receipt <span className="font-normal text-muted-foreground">(recommended)</span></label>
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
              {fieldError("receipt") ?? <p className="text-xs text-muted-foreground">Lets a statement imported later recognise this entry, so nothing is counted twice.</p>}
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

        {/* Who */}
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="flex flex-col gap-2">
            <label htmlFor="party" className="text-sm font-medium">{direction === "in" ? (church ? "From (the church)" : "From (payer)") : "Paid to"}</label>
            <input
              id="party"
              value={party}
              onChange={(e) => setParty(e.target.value)}
              placeholder={direction === "in" ? (church ? "e.g. St. Joseph Parish" : "Name as on M-PESA, or who gave the cash") : "Shop, transporter or person"}
              autoComplete="off"
              aria-invalid={error?.field === "payerName" || error?.field === "payeeName" || undefined}
              className={inputClass}
            />
            {fieldError("payerName", "payeeName")}
          </div>
          {(direction === "out" ? !isCash : source === "mpesa") && (
            <div className="flex flex-col gap-2">
              <label htmlFor="phone" className="text-sm font-medium">
                {direction === "in" ? "Phone" : CHANNELS.find((c) => c.value === channel)!.numberLabel} <span className="font-normal text-muted-foreground">(optional)</span>
              </label>
              <input id="phone" value={phone} onChange={(e) => setPhone(e.target.value)} inputMode="tel" placeholder={direction === "in" || channel === "send_money" || channel === "pochi" ? "0742 123 520" : "e.g. 247247"} autoComplete="off" className={inputClass} />
              {direction === "in" && <p className="text-xs text-muted-foreground">Stored as 0742***520, like M-PESA statements. Helps tell same-name payers apart.</p>}
            </div>
          )}
        </div>

        {(direction === "out" || church) && targetPicker}

        {direction === "out" && !isCash && (
          <div className="flex flex-col gap-2">
            <label htmlFor="fee" className="text-sm font-medium">M-PESA charge <span className="font-normal text-muted-foreground">(“Transaction cost” in the SMS)</span></label>
            <div className="flex h-11 items-center gap-2 rounded-(--radius-inner) px-3.5 ring-1 ring-border focus-within:ring-2 focus-within:ring-ring sm:max-w-48">
              <span className="text-sm text-muted-foreground">Ksh</span>
              <input id="fee" inputMode="decimal" value={fee} onChange={(e) => setFee(e.target.value.replace(/[^\d.]/g, ""))} placeholder="0" className="w-full min-w-0 bg-transparent text-base outline-none md:text-sm" />
            </div>
            {fieldError("fee") ?? <p className="text-xs text-muted-foreground">Recorded under M-PESA fees, so reports show what charges cost.</p>}
          </div>
        )}

        <div className="flex flex-col gap-2">
          <label htmlFor="note" className="text-sm font-medium">Note <span className="font-normal text-muted-foreground">(optional)</span></label>
          <input id="note" value={note} onChange={(e) => setNote(e.target.value)} placeholder={direction === "in" ? "e.g. Paid at Sunday service" : "e.g. Bus deposit for team building"} className={inputClass} />
        </div>

        {error && (!error.field || !["amount", "receipt", "occurredAt", "payerName", "payeeName", "target", "activityId", "kittyCategory", "fee"].includes(error.field)) && (
          <p className="text-sm text-destructive" role="alert">{error.message}</p>
        )}

        <button
          type="submit"
          disabled={pending}
          className="flex h-12 items-center justify-center gap-2 rounded-full bg-primary text-sm font-medium text-primary-foreground transition-opacity disabled:opacity-50"
        >
          {pending && <LoaderCircle className="size-4 animate-spin" />}
          {direction === "out" ? "Save expense" : church ? "Save church support" : "Save and sort"}
        </button>
        {direction === "in" && !church && (
          <p className="-mt-2 text-center text-xs text-muted-foreground">Next you&apos;ll pick who it&apos;s for, with the usual suggestions.</p>
        )}
      </section>
    </form>
  );
}
