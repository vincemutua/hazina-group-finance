"use client";

import { useEffect, useState, useTransition } from "react";
import { useFieldArray, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { LoaderCircle, Plus, Trash2 } from "lucide-react";
import type { ParsedSms } from "@/lib/sms/parse";
import type { RecordOptions } from "@/lib/data/record";
import { recordMoneyOutAction } from "@/lib/actions/money";
import { formatDay, formatKsh, toCents } from "@/lib/format";
import { normalizeName, titleCase } from "@/lib/names";
import { ITEMS } from "@/lib/money/split";
import { moneyOutSchema, type MoneyOutForm as MoneyOutInput, type MoneyOutValues } from "@/lib/validation/schemas";
import { buttonPrimary, buttonQuiet } from "@/components/cards/card";
import { ChipChoice, Field, FormSection, inputClass, Segmented } from "@/components/forms/controls";
import { centsToInput } from "./money-in-form";
import { Recorded } from "./success";
import { cn } from "@/lib/utils";

type Row = { item: string; provider: string; amount: string };
const emptyRow: Row = { item: "", provider: "", amount: "" };

/**
 * Record money out (requirements §4): paste the SMS → paid through someone? → the item, or a
 * short breakdown of who was paid → the event or collection, or general kitty spending.
 */
export function MoneyOutForm({ options, parsed }: { options: RecordOptions; parsed: { sms: ParsedSms; n: number } | null }) {
  const defaults: MoneyOutInput = {
    method: "mpesa",
    mpesaRef: "",
    recipientName: "",
    phoneMasked: "",
    amount: "",
    fee: "",
    paidAt: options.now,
    throughPerson: false,
    item: "",
    breakdown: [],
    eventId: "",
    note: "",
  };
  const form = useForm<MoneyOutInput, unknown, MoneyOutValues>({ resolver: zodResolver(moneyOutSchema), defaultValues: defaults });
  const { register, setValue, watch, handleSubmit, formState, setError, reset, control } = form;
  const rows = useFieldArray({ control, name: "breakdown" });
  const [pending, start] = useTransition();
  const [done, setDone] = useState<{ title: string; detail: string } | null>(null);
  const [serverError, setServerError] = useState<string | null>(null);

  const method = watch("method");
  const through = watch("throughPerson");
  const item = watch("item") ?? "";
  const recipient = watch("recipientName") ?? "";
  const amount = toCents(watch("amount") ?? "") ?? 0;
  const breakdown = (watch("breakdown") ?? []) as Row[];
  const errors = formState.errors;

  const accounted = breakdown.reduce((s, r) => s + (toCents(r.amount) ?? 0), 0);
  const unaccounted = amount - accounted;
  const providerFor = (name: string) => options.providers.find((p) => normalizeName(p.name) === normalizeName(name));

  // A pasted SMS fills the form.
  useEffect(() => {
    if (!parsed || parsed.sms.direction !== "out") return;
    const s = parsed.sms;
    setDone(null);
    setValue("method", "mpesa");
    if (s.receipt) setValue("mpesaRef", s.receipt);
    if (s.party) setValue("recipientName", s.party);
    setValue("phoneMasked", s.phone ?? "");
    if (s.amount) setValue("amount", centsToInput(s.amount));
    setValue("fee", s.fee ? centsToInput(s.fee) : "");
    if (s.occurredAt) setValue("paidAt", s.occurredAt);
  }, [parsed, setValue]);

  // A remembered provider brings its usual item ("Super Metro → Transport").
  const known = recipient.trim().length >= 2 ? providerFor(recipient) : undefined;
  useEffect(() => {
    if (!through && known?.item && !item) setValue("item", known.item);
  }, [through, known, item, setValue]);

  const events = options.events.filter((e) => e.type !== "registration");

  function submit(values: MoneyOutValues) {
    setServerError(null);
    start(async () => {
      const r = await recordMoneyOutAction(form.getValues()); // what was typed: the server runs the same rules
      if (!r.ok) {
        if (r.field && r.field in values) setError(r.field as keyof MoneyOutInput, { message: r.error });
        else setServerError(r.error);
        return;
      }
      const ev = events.find((e) => e.id === values.eventId);
      const left = values.throughPerson ? values.amount - values.breakdown.reduce((s, x) => s + x.amount, 0) : 0;
      setDone({
        title: `${formatKsh(values.amount)} out recorded`,
        detail: [
          `To ${titleCase(values.recipientName)}`,
          values.throughPerson ? null : values.item,
          ev ? ev.name : "General kitty spending",
          left > 0 ? `${formatKsh(left)} not yet accounted for` : null,
        ]
          .filter(Boolean)
          .join(" · "),
      });
      reset({ ...defaults, paidAt: options.now });
    });
  }

  if (done) return <Recorded title={done.title} detail={done.detail} onAgain={() => setDone(null)} />;

  const itemChoices = ITEMS.map((i) => ({ value: i as string, label: i as string }));

  return (
    <form onSubmit={handleSubmit(submit)} className="flex flex-col gap-(--space-grid)" noValidate>
      <datalist id="providers">
        {options.providers.map((p) => (
          <option key={p.name} value={p.name}>
            {p.item}
          </option>
        ))}
      </datalist>
      <datalist id="items">
        {ITEMS.map((i) => (
          <option key={i} value={i} />
        ))}
      </datalist>

      <FormSection title="The payment" step={1}>
        <Segmented
          label="How it went out"
          value={method ?? "mpesa"}
          onChange={(v) => {
            setValue("method", v);
            if (v === "cash") setValue("fee", "");
          }}
          options={[
            { value: "mpesa", label: "M-PESA" },
            { value: "cash", label: "Cash" },
          ]}
          className="sm:max-w-xs"
        />
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Paid to" htmlFor="recipientName" error={errors.recipientName?.message} hint={known ? `Known provider · usually ${known.item}` : "The name on the SMS"}>
            <input id="recipientName" {...register("recipientName")} list="providers" autoComplete="off" placeholder="e.g. SUPER METRO" className={inputClass} aria-invalid={!!errors.recipientName} />
          </Field>
          <Field label="Amount (Ksh)" htmlFor="amount" error={errors.amount?.message}>
            <input id="amount" {...register("amount")} inputMode="decimal" placeholder="e.g. 15,000" className={cn(inputClass, "tabular")} aria-invalid={!!errors.amount} />
          </Field>
          {method === "mpesa" && (
            <>
              <Field label="M-PESA reference" htmlFor="mpesaRef" error={errors.mpesaRef?.message} hint="Stops the same payment being recorded twice">
                <input id="mpesaRef" {...register("mpesaRef")} autoCapitalize="characters" autoComplete="off" placeholder="e.g. TLC4H2X9QZ" className={cn(inputClass, "uppercase tabular")} aria-invalid={!!errors.mpesaRef} />
              </Field>
              <Field label="M-PESA charge (Ksh)" htmlFor="fee" error={errors.fee?.message} optional hint="The transaction cost on the SMS">
                <input id="fee" {...register("fee")} inputMode="decimal" placeholder="e.g. 33" className={cn(inputClass, "tabular")} aria-invalid={!!errors.fee} />
              </Field>
            </>
          )}
          <Field label="Date and time" htmlFor="paidAt" error={errors.paidAt?.message}>
            <input id="paidAt" type="datetime-local" {...register("paidAt")} className={inputClass} aria-invalid={!!errors.paidAt} />
          </Field>
        </div>
      </FormSection>

      <FormSection title="Paid through someone?" step={2}>
        <Segmented
          label="Paid through someone"
          value={through ? "yes" : "no"}
          onChange={(v) => {
            setValue("throughPerson", v === "yes");
            if (v === "yes" && rows.fields.length === 0) rows.append({ ...emptyRow });
          }}
          options={[
            { value: "no", label: "No, paid the provider" },
            { value: "yes", label: "Yes, through a person" },
          ]}
          className="sm:max-w-md"
        />

        {!through ? (
          <div className="flex flex-col gap-2">
            <p className="text-sm font-medium">What it paid for</p>
            <ChipChoice<string> label="What it paid for" value={ITEMS.includes(item as (typeof ITEMS)[number]) ? item : ""} onChange={(v) => setValue("item", v, { shouldValidate: formState.isSubmitted })} options={itemChoices} />
            <input {...register("item")} aria-label="Or type the item" placeholder="Or type it, e.g. Tents" className={cn(inputClass, "sm:max-w-xs")} aria-invalid={!!errors.item} />
            {errors.item && <p className="text-xs text-destructive">{errors.item.message}</p>}
          </div>
        ) : (
          <div className="flex flex-col gap-3">
            <p className="text-sm text-muted-foreground">Who {recipient.trim() ? titleCase(recipient) : "they"} paid. You can leave this for later and fill it in after the event.</p>
            {rows.fields.map((f, i) => {
              const e = errors.breakdown?.[i];
              return (
                <div key={f.id} className="grid grid-cols-[1fr_auto] gap-2 rounded-(--radius-inner) bg-secondary p-3 sm:grid-cols-[1fr_1fr_8rem_auto] sm:items-start">
                  <div className="col-span-1 flex flex-col gap-1">
                    <input
                      {...register(`breakdown.${i}.provider`, {
                        onChange: (ev: React.ChangeEvent<HTMLInputElement>) => {
                          const p = providerFor(ev.target.value);
                          if (p && !breakdown[i]?.item) setValue(`breakdown.${i}.item`, p.item);
                        },
                      })}
                      list="providers"
                      aria-label={`Provider ${i + 1}`}
                      placeholder="Provider, e.g. Super Metro"
                      className={inputClass}
                    />
                  </div>
                  <button type="button" onClick={() => rows.remove(i)} aria-label={`Remove row ${i + 1}`} className="grid size-11 place-items-center rounded-full text-muted-foreground hover:bg-card hover:text-destructive sm:order-last">
                    <Trash2 className="size-4" />
                  </button>
                  <div className="flex flex-col gap-1">
                    <input {...register(`breakdown.${i}.item`)} list="items" aria-label={`Item ${i + 1}`} placeholder="Item, e.g. Transport" className={inputClass} aria-invalid={!!e?.item} />
                    {e?.item && <p className="text-xs text-destructive">{e.item.message}</p>}
                  </div>
                  <div className="flex flex-col gap-1">
                    <input {...register(`breakdown.${i}.amount`)} inputMode="decimal" aria-label={`Amount ${i + 1}`} placeholder="Ksh" className={cn(inputClass, "tabular")} aria-invalid={!!e?.amount} />
                    {e?.amount && <p className="text-xs text-destructive">{e.amount.message}</p>}
                  </div>
                </div>
              );
            })}
            <button type="button" onClick={() => rows.append({ ...emptyRow })} className={cn(buttonQuiet, "self-start")}>
              <Plus className="size-4" /> Add a row
            </button>
            {amount > 0 && (
              <p className={cn("rounded-(--radius-inner) px-3.5 py-3 text-sm tabular", unaccounted < 0 ? "bg-destructive/10 text-destructive" : unaccounted > 0 ? "bg-warning/10 text-warning" : "bg-secondary text-money-in")}>
                {unaccounted > 0
                  ? `${formatKsh(unaccounted)} not yet accounted for`
                  : unaccounted < 0
                    ? `The breakdown is ${formatKsh(-unaccounted)} more than was sent.`
                    : "All accounted for ✓"}
              </p>
            )}
            {errors.breakdown?.message && <p className="text-xs text-destructive">{errors.breakdown.message}</p>}
          </div>
        )}
      </FormSection>

      <FormSection title="For which event" step={3}>
        <Field label="Event or collection" htmlFor="eventId" error={errors.eventId?.message}>
          <select id="eventId" {...register("eventId")} className={inputClass}>
            <option value="">General kitty spending</option>
            {events.map((e) => (
              <option key={e.id} value={e.id}>
                {e.name} · {formatDay(e.eventDate, { weekday: false })}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Note" htmlFor="note" optional>
          <input id="note" {...register("note")} autoComplete="off" placeholder="e.g. Deposit for the bus" className={inputClass} />
        </Field>
      </FormSection>

      {serverError && (
        <p className="rounded-(--radius-inner) bg-destructive/10 px-3.5 py-3 text-sm text-destructive" role="alert">
          {serverError}
        </p>
      )}

      <div className="flex items-center justify-end gap-3">
        <button type="submit" disabled={pending} className={cn(buttonPrimary, "h-12 px-6 text-base")}>
          {pending && <LoaderCircle className="size-4 animate-spin" />} Confirm
        </button>
      </div>
    </form>
  );
}
