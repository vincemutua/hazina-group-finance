"use client";

import { useEffect, useMemo, useState, useTransition } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { LoaderCircle, UserCheck, UserPlus } from "lucide-react";
import type { ParsedSms } from "@/lib/sms/parse";
import type { RecordOptions } from "@/lib/data/record";
import { recordMoneyInAction } from "@/lib/actions/money";
import { formatDay, formatKsh, toCents } from "@/lib/format";
import { normalizeName, titleCase } from "@/lib/names";
import { splitEvenly } from "@/lib/money/split";
import { moneyInSchema, MEMBER_PURPOSES, PURPOSE_LABEL, PURPOSES, type MoneyInForm, type MoneyInValues, type Purpose } from "@/lib/validation/schemas";
import { buttonPrimary } from "@/components/cards/card";
import { ChipChoice, Field, FormSection, inputClass, Segmented } from "@/components/forms/controls";
import { MemberPicker } from "./member-picker";
import { Recorded } from "./success";
import { cn } from "@/lib/utils";

/** Cents → what goes in the amount box ("1200" or "1200.50"). */
export const centsToInput = (c: number) => (c % 100 ? (c / 100).toFixed(2) : String(c / 100));

/**
 * Record money in (requirements §3): paste the SMS → third party yes / no → what it's for →
 * confirm. Without a third party, the name on the SMS is the member (one tap to confirm).
 */
export function MoneyInForm({ options, parsed }: { options: RecordOptions; parsed: { sms: ParsedSms; n: number } | null }) {
  const defaults: Partial<MoneyInForm> = {
    method: "mpesa",
    mpesaRef: "",
    payerName: "",
    phoneMasked: "",
    amount: "",
    paidAt: options.now,
    thirdParty: false,
    eventId: "",
    memberIds: [],
    newMembers: [],
    newRole: "member",
    note: "",
  };
  const form = useForm<MoneyInForm, unknown, MoneyInValues>({ resolver: zodResolver(moneyInSchema), defaultValues: defaults });
  const { register, setValue, watch, handleSubmit, formState, setError, reset } = form;
  const [pending, start] = useTransition();
  const [done, setDone] = useState<{ title: string; detail: string } | null>(null);
  const [serverError, setServerError] = useState<string | null>(null);

  const method = watch("method");
  const payerName = watch("payerName") ?? "";
  const thirdParty = watch("thirdParty");
  const purpose = watch("purpose") as Purpose | undefined;
  const eventId = Number(watch("eventId")) || null;
  const memberIds = (watch("memberIds") ?? []) as number[];
  const firstMember = memberIds[0] ?? null;
  const newMembers = watch("newMembers") ?? [];
  const amount = toCents(watch("amount") ?? "") ?? 0;
  const errors = formState.errors;

  // A pasted SMS fills the form.
  useEffect(() => {
    if (!parsed || parsed.sms.direction === "out") return;
    const s = parsed.sms;
    setDone(null);
    setValue("method", "mpesa");
    if (s.receipt) setValue("mpesaRef", s.receipt);
    if (s.party) setValue("payerName", s.party);
    setValue("phoneMasked", s.phone ?? "");
    if (s.amount) setValue("amount", centsToInput(s.amount));
    if (s.occurredAt) setValue("paidAt", s.occurredAt);
    if (s.kind === "bank_transfer") setValue("purpose", "church");
  }, [parsed, setValue]);

  const events = options.events.filter((e) =>
    purpose === "church" ? e.type !== "registration" : purpose === "registration" || purpose === "event" || purpose === "collection" ? e.type === purpose : false,
  );
  const event = options.events.find((e) => e.id === eventId) ?? null;

  // Only one registration or event to choose from: choose it.
  useEffect(() => {
    if (events.length === 1 && eventId !== events[0]!.id) setValue("eventId", events[0]!.id);
    if (eventId && !events.some((e) => e.id === eventId)) setValue("eventId", "");
  }, [purpose, events, eventId, setValue]);

  // Who it's for, when the payer is the member: match the SMS name to a person.
  const matches = useMemo(() => {
    const key = normalizeName(payerName);
    return key ? options.people.filter((p) => normalizeName(p.name) === key) : [];
  }, [payerName, options.people]);
  const forMembers = purpose ? MEMBER_PURPOSES.includes(purpose) : false;
  useEffect(() => {
    if (thirdParty) return;
    if (!purpose || purpose === "church" || payerName.trim().length < 2) {
      setValue("memberIds", []);
      setValue("newMembers", []);
      return;
    }
    if (matches.length) {
      if (!matches.some((m) => m.id === firstMember)) setValue("memberIds", [matches[0]!.id]);
      setValue("newMembers", []);
    } else if (forMembers) {
      setValue("memberIds", []);
      setValue("newMembers", [titleCase(payerName)]);
    } else {
      setValue("memberIds", []);
      setValue("newMembers", []);
    }
  }, [thirdParty, purpose, payerName, matches, forMembers, firstMember, setValue]);

  const people = purpose === "registration" || purpose === "event" ? options.people.filter((p) => p.role === "member") : options.people;
  const count = memberIds.length + newMembers.length;
  const expected = event && (event.type === "registration" || event.type === "event") ? event.amountPerPerson * count : null;
  const shares = count ? splitEvenly(amount, count) : [];

  function submit(values: MoneyInValues) {
    setServerError(null);
    start(async () => {
      const r = await recordMoneyInAction(form.getValues()); // what was typed: the server runs the same rules
      if (!r.ok) {
        if (r.field && r.field in values) setError(r.field as keyof MoneyInForm, { message: r.error });
        else setServerError(r.error);
        return;
      }
      const forWhom = r.data.covered.length ? ` for ${r.data.covered.join(", ")}` : "";
      setDone({ title: `${formatKsh(values.amount)} recorded`, detail: `From ${titleCase(values.payerName)}${forWhom}${r.data.event ? ` · ${r.data.event}` : ""}` });
      reset({ ...defaults, paidAt: options.now });
    });
  }

  if (done) return <Recorded title={done.title} detail={done.detail} onAgain={() => setDone(null)} />;

  return (
    <form onSubmit={handleSubmit(submit)} className="flex flex-col gap-(--space-grid)" noValidate>
      <FormSection title="The payment" step={1}>
        <Segmented
          label="How it came in"
          value={method ?? "mpesa"}
          onChange={(v) => setValue("method", v)}
          options={[
            { value: "mpesa", label: "M-PESA" },
            { value: "cash", label: "Cash" },
          ]}
          className="sm:max-w-xs"
        />
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Who paid" htmlFor="payerName" error={errors.payerName?.message} hint="The name on the SMS">
            <input id="payerName" {...register("payerName")} autoComplete="off" placeholder="e.g. JANE WANJIKU" className={inputClass} aria-invalid={!!errors.payerName} />
          </Field>
          <Field label="Amount (Ksh)" htmlFor="amount" error={errors.amount?.message}>
            <input id="amount" {...register("amount")} inputMode="decimal" placeholder="e.g. 1,200" className={cn(inputClass, "tabular")} aria-invalid={!!errors.amount} />
          </Field>
          {method === "mpesa" && (
            <Field label="M-PESA reference" htmlFor="mpesaRef" error={errors.mpesaRef?.message} hint="Stops the same payment being recorded twice">
              <input id="mpesaRef" {...register("mpesaRef")} autoCapitalize="characters" autoComplete="off" placeholder="e.g. TLC4H2X9QZ" className={cn(inputClass, "uppercase tabular")} aria-invalid={!!errors.mpesaRef} />
            </Field>
          )}
          <Field label="Date and time" htmlFor="paidAt" error={errors.paidAt?.message}>
            <input id="paidAt" type="datetime-local" {...register("paidAt")} className={inputClass} aria-invalid={!!errors.paidAt} />
          </Field>
        </div>
      </FormSection>

      <FormSection title="What it's for" step={2}>
        <ChipChoice<Purpose> label="What it's for" value={purpose ?? ""} onChange={(v) => setValue("purpose", v, { shouldValidate: formState.isSubmitted })} options={PURPOSES.map((p) => ({ value: p, label: PURPOSE_LABEL[p] }))} />
        {errors.purpose && <p className="text-xs text-destructive">{errors.purpose.message}</p>}
        {purpose && purpose !== "donation" && (
          <Field label={purpose === "registration" ? "Registration" : purpose === "church" ? "For which event or collection" : `Which ${purpose}`} htmlFor="eventId" error={errors.eventId?.message} optional={purpose === "church"}>
            {events.length ? (
              <select id="eventId" {...register("eventId")} className={inputClass} aria-invalid={!!errors.eventId}>
                <option value="">{purpose === "church" ? "General: the kitty" : "Choose…"}</option>
                {events.map((e) => (
                  <option key={e.id} value={e.id}>
                    {e.name} · {formatDay(e.eventDate, { weekday: false })} · {formatKsh(e.amountPerPerson, { decimals: false })}
                    {e.type === "collection" ? " guide" : " each"}
                  </option>
                ))}
              </select>
            ) : (
              <p className="text-sm text-muted-foreground">
                {purpose === "registration" ? "This year's registration isn't set up yet: set it up under Members." : `There's no open ${purpose === "church" ? "event or collection" : purpose}. Add one under Events.`}
              </p>
            )}
          </Field>
        )}
      </FormSection>

      {purpose && purpose !== "church" && (
        <FormSection title="Who it's for" step={3}>
          {forMembers && (
            <Segmented
              label="Third party"
              value={thirdParty ? "yes" : "no"}
              onChange={(v) => {
                setValue("thirdParty", v === "yes");
                setValue("memberIds", []);
                setValue("newMembers", []);
              }}
              options={[
                { value: "no", label: "Paid for themselves" },
                { value: "yes", label: "Third party" },
              ]}
              className="sm:max-w-md"
            />
          )}

          {!thirdParty ? (
            payerName.trim().length < 2 ? (
              <p className="text-sm text-muted-foreground">Enter who paid above.</p>
            ) : matches.length > 1 ? (
              <Field label="Which one?" htmlFor="match">
                <select id="match" value={memberIds[0] ?? ""} onChange={(e) => setValue("memberIds", [Number(e.target.value)])} className={inputClass}>
                  {matches.map((m, i) => (
                    <option key={m.id} value={m.id}>
                      {m.name} ({m.role}, #{i + 1})
                    </option>
                  ))}
                </select>
              </Field>
            ) : matches.length === 1 ? (
              <p className="flex items-center gap-2 text-sm">
                <UserCheck className="size-4 text-money-in" /> <span className="font-medium">{matches[0]!.name}</span>
                <span className="text-muted-foreground">({matches[0]!.role})</span>
                {event?.paidIds.includes(matches[0]!.id) && <span className="text-destructive">· has already paid for {event.name}</span>}
              </p>
            ) : forMembers ? (
              <div className="flex flex-col gap-3">
                <p className="flex items-center gap-2 text-sm">
                  <UserPlus className="size-4 text-warning" /> New: <span className="font-medium">{titleCase(payerName)}</span>
                </p>
                {purpose === "collection" && (
                  <Segmented
                    label="Role"
                    value={watch("newRole") ?? "member"}
                    onChange={(v) => setValue("newRole", v)}
                    options={[
                      { value: "member", label: "Member" },
                      { value: "patron", label: "Patron" },
                      { value: "matron", label: "Matron" },
                    ]}
                    className="sm:max-w-sm"
                  />
                )}
              </div>
            ) : (
              <p className="text-sm text-muted-foreground">Not linked to a member: {titleCase(payerName)} isn&apos;t on the list.</p>
            )
          ) : (
            <>
              <p className="text-sm text-muted-foreground">Who the third party is doesn&apos;t matter: pick the member(s) this payment covers.</p>
              <MemberPicker
                people={people}
                selected={memberIds}
                newNames={newMembers}
                paidIds={event?.paidIds ?? []}
                onChange={(ids, names) => {
                  setValue("memberIds", ids, { shouldValidate: formState.isSubmitted });
                  setValue("newMembers", names, { shouldValidate: formState.isSubmitted });
                }}
              />
            </>
          )}
          {errors.memberIds && <p className="text-xs text-destructive">{errors.memberIds.message}</p>}

          {count > 0 && amount > 0 && (
            <div className="rounded-(--radius-inner) bg-secondary px-3.5 py-3 text-sm tabular">
              {count > 1 && (
                <p>
                  Split: <span className="font-semibold">{formatKsh(shares[0]!)}</span> each for {count} members
                </p>
              )}
              {expected != null && (
                <p className={cn(amount === expected ? "text-money-in" : "text-destructive", count > 1 && "mt-1")}>
                  {amount === expected
                    ? `Full payment ✓ (${count} × ${formatKsh(event!.amountPerPerson, { decimals: false })})`
                    : `Expected ${formatKsh(expected, { decimals: false })} for ${count} × ${formatKsh(event!.amountPerPerson, { decimals: false })}: only full payments are accepted.`}
                </p>
              )}
            </div>
          )}
        </FormSection>
      )}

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
