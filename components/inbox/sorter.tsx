"use client";

import { useId, useMemo, useState, useTransition } from "react";
import { Check, CircleAlert, LoaderCircle, Plus, Search, Sparkles, UserPlus, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { titleCase, compareNames, normalizeName } from "@/lib/names";
import { formatKsh } from "@/lib/format";
import type { InboxData, InboxPayment } from "@/lib/data/inbox-core";
import type { Confidence } from "@/lib/matching/suggest";
import { Money } from "@/components/dashboard/money";
import {
  autoAmounts,
  checkForm,
  initialLines,
  lineKey,
  linesFromPlan,
  needsMember,
  owing,
  type Line,
  type Purpose,
} from "./model";

type Props = {
  payment: InboxPayment;
  when: string;
  data: InboxData;
  onConfirm: (payerId: number | null, lines: Line[]) => Promise<boolean>;
};

const CONFIDENCE: Record<Confidence, { label: string; className: string }> = {
  high: { label: "Strong match", className: "bg-success/15 text-success" },
  medium: { label: "Check", className: "bg-amber-500/15 text-amber-700 dark:text-amber-400" },
  low: { label: "Idea", className: "bg-secondary text-muted-foreground" },
};

export function Sorter({ payment, when, data, onConfirm }: Props) {
  const s = payment.suggestion;
  const uid = useId();
  const memberName = (id: number | null) => (id == null ? "No member" : (data.members.find((m) => m.id === id)?.fullName ?? "Member"));
  const linkedOf = (key: string) => (key === "new" ? s.selfMemberIds : (data.payers[Number(key)]?.memberIds ?? []));

  const startKey = s.selectedPayerId ? String(s.selectedPayerId) : "new";
  const start = initialLines(payment, startKey, linkedOf(startKey));

  const [payerKey, setPayerKey] = useState(startKey);
  const [choosingPayer, setChoosingPayer] = useState(!s.selectedPayerId && s.candidates.length > 0);
  const [lines, setLines] = useState<Line[]>(start.lines);
  const [plan, setPlan] = useState<string | null>(start.plan);
  const [edited, setEdited] = useState(false);
  const [query, setQuery] = useState("");
  const [pending, startTransition] = useTransition();

  const plans = s.plans[payerKey] ?? [];
  const linked = linkedOf(payerKey);
  const total = payment.amount;
  const assigned = lines.reduce((sum, l) => sum + l.amount, 0);
  const left = total - assigned;
  const check = checkForm(lines, total);
  const common = lines.length && lines.every((l) => l.purpose === lines[0].purpose) ? lines[0].purpose : "";

  // Chips: the payer's members first, then name / surname hints, then anyone already picked.
  const chipIds = useMemo(() => {
    const ids = [...linked];
    if (payerKey === "new") for (const id of s.surnameMemberIds) if (!ids.includes(id)) ids.push(id);
    for (const l of lines) if (l.memberId && !ids.includes(l.memberId)) ids.push(l.memberId);
    return ids;
  }, [linked, payerKey, s.surnameMemberIds, lines]);

  const results = useMemo(() => {
    const q = normalizeName(query);
    if (q.length < 2) return [];
    return data.members
      .map((m) => {
        const n = normalizeName(m.fullName);
        const starts = n.split(" ").some((t) => t.startsWith(q.split(" ")[0]));
        const contains = n.includes(q);
        const fuzzy = compareNames(q, m.fullName);
        const score = contains ? 2 : starts ? 1.5 : fuzzy.covers ? fuzzy.score : 0;
        return { m, score };
      })
      .filter((r) => r.score >= 0.7)
      .sort((a, b) => b.score - a.score)
      .slice(0, 6)
      .map((r) => r.m);
  }, [query, data.members]);

  const commit = (next: Line[], keepAmounts = edited) => {
    setPlan(null);
    setLines(keepAmounts ? next : autoAmounts(next, total, data));
  };

  const choosePayer = (key: string) => {
    setPayerKey(key);
    setChoosingPayer(false);
    const init = initialLines(payment, key, linkedOf(key));
    setLines(init.lines);
    setPlan(init.plan);
    setEdited(false);
  };

  const applyPlan = (key: string) => {
    const p = plans.find((x) => x.key === key);
    if (!p) return;
    setLines(linesFromPlan(p));
    setPlan(p.key);
    setEdited(false);
  };

  const toggleMember = (id: number) => {
    const has = lines.some((l) => l.memberId === id);
    const purpose = common && needsMember(common) ? common : common || "";
    commit(
      has
        ? lines.filter((l) => l.memberId !== id)
        : [...lines.filter((l) => l.memberId !== null || l.newMemberName), { key: lineKey(), memberId: id, newMemberName: null, purpose: purpose === "c:donation" ? "" : purpose, amount: 0 }],
    );
  };

  const addNewMember = (name: string) => {
    const clean = titleCase(name);
    if (clean.length < 2) return;
    commit([...lines, { key: lineKey(), memberId: null, newMemberName: clean, purpose: common === "c:donation" ? "" : common, amount: 0 }]);
    setQuery("");
  };

  const setCommonPurpose = (p: Purpose) => {
    if (p === "c:donation" && !lines.some((l) => l.memberId || l.newMemberName)) {
      commit([{ key: lineKey(), memberId: null, newMemberName: null, purpose: p, amount: total }], false);
      return;
    }
    commit(
      lines.length ? lines.map((l) => ({ ...l, purpose: p })) : [{ key: lineKey(), memberId: null, newMemberName: null, purpose: p, amount: total }],
      false,
    );
    setEdited(false);
  };

  const purposes: { value: Purpose; label: string; hint?: string }[] = [
    ...data.activities.map((a) => ({ value: `a:${a.id}`, label: a.name, hint: a.fee ? formatKsh(a.fee, { decimals: false }) : undefined })),
    ...data.categories.filter((c) => c.slug !== "activity").map((c) => ({ value: `c:${c.slug}`, label: c.name })),
  ];

  const confirm = () =>
    startTransition(async () => {
      const ok = await onConfirm(payerKey === "new" ? null : Number(payerKey), lines);
      if (!ok) setPlan((p) => p);
    });

  const candidate = s.candidates.find((c) => String(c.payerId) === payerKey);

  return (
    <div className="flex flex-col">
      {/* Payment */}
      <header className="flex flex-col gap-1 pb-5">
        <p className="text-sm text-muted-foreground">{when} · {payment.account}</p>
        <Money cents={total} className="text-[2.75rem] leading-none" />
        <p className="mt-1 font-medium">
          from {titleCase(payment.senderName || "Unknown sender")}
          {payment.senderPhone && <span className="ml-2 text-sm font-normal text-muted-foreground tabular">{payment.senderPhone}</span>}
        </p>
        {payment.note && <p className="text-sm text-muted-foreground">“{payment.note}”</p>}
      </header>

      <div className="flex flex-col gap-6">
        {/* 1. Who sent it */}
        <section aria-labelledby={`${uid}-payer`} className="flex flex-col gap-2.5">
          <h3 id={`${uid}-payer`} className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">Who sent it</h3>
          {!choosingPayer ? (
            <div className="flex items-start gap-3 rounded-(--radius-inner) bg-secondary/60 p-3">
              {candidate ? <Check className="mt-0.5 size-4 shrink-0 text-success" /> : <UserPlus className="mt-0.5 size-4 shrink-0 text-muted-foreground" />}
              <div className="min-w-0 flex-1 text-sm">
                <p className="font-medium">
                  {candidate ? `Known payer · ${titleCase(candidate.displayName)}` : "New payer"}
                </p>
                <p className="text-muted-foreground">
                  {candidate
                    ? `${candidate.reason}${linked.length ? ` · pays for ${linked.map((id) => memberName(id).split(" ")[0]).join(", ")}` : ""}`
                    : "They'll be remembered once you confirm, with the members you pick."}
                </p>
              </div>
              {s.candidates.length > 0 && (
                <button type="button" onClick={() => setChoosingPayer(true)} className="shrink-0 text-sm font-medium text-primary underline-offset-4 hover:underline">
                  Change
                </button>
              )}
            </div>
          ) : (
            <div role="radiogroup" aria-labelledby={`${uid}-payer`} className="flex flex-col gap-2">
              {s.candidates.map((c) => (
                <PayerOption
                  key={c.payerId}
                  selected={payerKey === String(c.payerId)}
                  onSelect={() => choosePayer(String(c.payerId))}
                  title={`${titleCase(c.displayName)} · ${c.phoneMasked || "no phone"}`}
                  detail={`${c.reason}${c.memberIds.length ? ` · pays for ${c.memberIds.map((id) => memberName(id).split(" ")[0]).join(", ")}` : ""}`}
                  warn={c.match !== "same"}
                />
              ))}
              <PayerOption
                selected={payerKey === "new"}
                onSelect={() => choosePayer("new")}
                title="Someone new"
                detail="Record the sender as a new payer"
              />
            </div>
          )}
        </section>

        {/* 2. Suggestions */}
        {plans.length > 0 && (
          <section aria-labelledby={`${uid}-plans`} className="flex flex-col gap-2.5">
            <h3 id={`${uid}-plans`} className="flex items-center gap-1.5 text-xs font-semibold tracking-wide text-muted-foreground uppercase">
              <Sparkles className="size-3.5" /> Suggested
            </h3>
            <div className="flex flex-col gap-2">
              {plans.map((p) => (
                <button
                  key={p.key}
                  type="button"
                  onClick={() => applyPlan(p.key)}
                  aria-pressed={plan === p.key}
                  className={cn(
                    "flex items-start gap-3 rounded-(--radius-inner) p-3 text-left ring-1 transition-colors",
                    plan === p.key ? "bg-primary/8 ring-primary" : "ring-border hover:bg-accent",
                  )}
                >
                  <span className={cn("mt-0.5 grid size-4 shrink-0 place-items-center rounded-full ring-1", plan === p.key ? "bg-primary text-primary-foreground ring-primary" : "ring-border")}>
                    {plan === p.key && <Check className="size-3" />}
                  </span>
                  <span className="min-w-0 flex-1 text-sm">
                    <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
                      <span className="font-medium">{p.label}</span>
                      <span className={cn("rounded-full px-2 py-0.5 text-[11px] font-medium", CONFIDENCE[p.confidence].className)}>
                        {CONFIDENCE[p.confidence].label}
                      </span>
                    </span>
                    <span className="mt-0.5 block text-muted-foreground">{p.reason}</span>
                  </span>
                </button>
              ))}
            </div>
          </section>
        )}

        {/* 3. Paying for */}
        <section aria-labelledby={`${uid}-members`} className="flex flex-col gap-2.5">
          <h3 id={`${uid}-members`} className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">Paying for</h3>
          {chipIds.length > 0 && (
            <div className="flex flex-wrap gap-2">
              {chipIds.map((id) => {
                const on = lines.some((l) => l.memberId === id);
                const hint = linked.includes(id) ? null : s.selfMemberIds.includes(id) ? "Self?" : s.surnameMemberIds.includes(id) ? "Same surname" : null;
                return (
                  <button
                    key={id}
                    type="button"
                    aria-pressed={on}
                    onClick={() => toggleMember(id)}
                    className={cn(
                      "flex h-10 items-center gap-1.5 rounded-full px-4 text-sm font-medium ring-1 transition-colors",
                      on ? "bg-primary text-primary-foreground ring-primary" : "ring-border hover:bg-accent",
                    )}
                  >
                    {on && <Check className="size-3.5" />}
                    {memberName(id)}
                    {hint && <span className={cn("text-[11px] font-normal", on ? "opacity-80" : "text-muted-foreground")}>· {hint}</span>}
                  </button>
                );
              })}
            </div>
          )}
          <div className="relative">
            <Search className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted-foreground" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Find or add a member"
              aria-label="Find or add a member"
              className="h-11 w-full rounded-full bg-transparent pr-4 pl-10 text-base ring-1 ring-border outline-none placeholder:text-muted-foreground focus-visible:ring-2 focus-visible:ring-ring md:text-sm"
            />
          </div>
          {query.trim().length >= 2 && (
            <ul className="flex flex-col overflow-hidden rounded-(--radius-inner) ring-1 ring-border">
              {results.map((m) => (
                <li key={m.id}>
                  <button
                    type="button"
                    onClick={() => {
                      if (!lines.some((l) => l.memberId === m.id)) toggleMember(m.id);
                      setQuery("");
                    }}
                    className="flex w-full items-center justify-between px-4 py-3 text-left text-sm hover:bg-accent"
                  >
                    {m.fullName}
                    {lines.some((l) => l.memberId === m.id) && <Check className="size-4 text-success" />}
                  </button>
                </li>
              ))}
              <li>
                <button type="button" onClick={() => addNewMember(query)} className="flex w-full items-center gap-2 px-4 py-3 text-left text-sm font-medium text-primary hover:bg-accent">
                  <Plus className="size-4" /> Add “{titleCase(query)}” as a new member
                </button>
              </li>
            </ul>
          )}
        </section>

        {/* 4. What for */}
        <section aria-labelledby={`${uid}-purpose`} className="flex flex-col gap-2.5">
          <h3 id={`${uid}-purpose`} className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
            What for{lines.length > 1 && !common ? " · mixed" : ""}
          </h3>
          <div className="flex flex-wrap gap-2">
            {purposes.map((p) => (
              <button
                key={p.value}
                type="button"
                aria-pressed={common === p.value}
                onClick={() => setCommonPurpose(p.value)}
                className={cn(
                  "flex h-10 items-center gap-1.5 rounded-full px-4 text-sm font-medium ring-1 transition-colors",
                  common === p.value ? "bg-primary text-primary-foreground ring-primary" : "ring-border hover:bg-accent",
                )}
              >
                {p.label}
                {p.hint && <span className={cn("text-[11px] font-normal", common === p.value ? "opacity-80" : "text-muted-foreground")}>{p.hint}</span>}
              </button>
            ))}
          </div>
        </section>

        {/* 5. Split */}
        {lines.length > 0 && (
          <section aria-labelledby={`${uid}-split`} className="flex flex-col gap-2.5">
            <div className="flex items-center justify-between">
              <h3 id={`${uid}-split`} className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">Split</h3>
              {lines.length > 1 && (
                <button
                  type="button"
                  onClick={() => {
                    setEdited(false);
                    setLines(autoAmounts(lines, total, data));
                  }}
                  className="text-sm font-medium text-primary underline-offset-4 hover:underline"
                >
                  Fill in amounts
                </button>
              )}
            </div>
            <ul className="flex flex-col divide-y divide-border rounded-(--radius-inner) ring-1 ring-border">
              {lines.map((l) => {
                const owes = owing(data, l.memberId, l.purpose);
                return (
                  <li key={l.key} className="flex flex-wrap items-center gap-x-3 gap-y-2 p-3">
                    <div className="min-w-0 flex-1 basis-40">
                      <p className="truncate text-sm font-medium">
                        {l.newMemberName ? `${l.newMemberName}` : memberName(l.memberId)}
                        {l.newMemberName && <span className="ml-1.5 rounded-full bg-primary/15 px-1.5 py-0.5 text-[11px] font-medium text-primary">New</span>}
                      </p>
                      <select
                        value={l.purpose}
                        onChange={(e) => {
                          setPlan(null);
                          setLines(lines.map((x) => (x.key === l.key ? { ...x, purpose: e.target.value } : x)));
                        }}
                        aria-label={`What ${l.newMemberName ?? memberName(l.memberId)}'s part is for`}
                        className="mt-0.5 max-w-full truncate bg-transparent text-sm text-muted-foreground outline-none focus-visible:text-foreground"
                      >
                        <option value="">What for?</option>
                        {purposes.map((p) => (
                          <option key={p.value} value={p.value}>{p.label}</option>
                        ))}
                      </select>
                      {owes != null && (
                        <p className={cn("text-xs", owes === 0 ? "text-amber-700 dark:text-amber-400" : "text-muted-foreground")}>
                          {owes === 0 ? "Already paid in full: this would be extra" : `Owes ${formatKsh(owes, { decimals: false })}`}
                        </p>
                      )}
                    </div>
                    <label className="flex h-10 w-32 items-center gap-1.5 rounded-full px-3.5 ring-1 ring-border focus-within:ring-2 focus-within:ring-ring">
                      <span className="text-sm text-muted-foreground">Ksh</span>
                      <input
                        inputMode="numeric"
                        value={l.amount ? String(Math.round(l.amount / 100)) : ""}
                        onChange={(e) => {
                          const v = Number(e.target.value.replace(/\D/g, "").slice(0, 9) || 0) * 100;
                          setEdited(true);
                          setPlan(null);
                          setLines(lines.map((x) => (x.key === l.key ? { ...x, amount: v } : x)));
                        }}
                        aria-label={`Amount for ${l.newMemberName ?? memberName(l.memberId)}`}
                        className="w-full min-w-0 bg-transparent text-right text-base font-medium tabular outline-none md:text-sm"
                      />
                    </label>
                    <button
                      type="button"
                      onClick={() => commit(lines.filter((x) => x.key !== l.key))}
                      aria-label={`Remove ${l.newMemberName ?? memberName(l.memberId)}`}
                      className="grid size-9 place-items-center rounded-full text-muted-foreground hover:bg-accent hover:text-foreground"
                    >
                      <X className="size-4" />
                    </button>
                  </li>
                );
              })}
            </ul>
          </section>
        )}
      </div>

      {/* Confirm */}
      <footer className="sticky bottom-0 mt-6 -mx-(--space-card) flex items-center gap-3 border-t border-border bg-card/95 px-(--space-card) pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] backdrop-blur">
        <p className="min-w-0 flex-1 text-sm" aria-live="polite">
          {check.ok ? (
            <span className="flex items-center gap-1.5 font-medium text-success"><Check className="size-4" /> All assigned</span>
          ) : (
            <span className="flex items-center gap-1.5 text-muted-foreground">
              <CircleAlert className="size-4 shrink-0" />
              <span className="truncate">
                {check.reason}
                {left !== 0 && lines.length > 0 && ` · ${formatKsh(Math.abs(left), { decimals: false })} ${left > 0 ? "left" : "over"}`}
              </span>
            </span>
          )}
        </p>
        <button
          type="button"
          disabled={!check.ok || pending}
          onClick={confirm}
          className="flex h-11 shrink-0 items-center gap-2 rounded-full bg-primary px-5 text-sm font-medium text-primary-foreground transition-opacity disabled:opacity-40"
        >
          {pending && <LoaderCircle className="size-4 animate-spin" />}
          Confirm
        </button>
      </footer>
    </div>
  );
}

function PayerOption({ selected, onSelect, title, detail, warn }: { selected: boolean; onSelect: () => void; title: string; detail: string; warn?: boolean }) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={selected}
      onClick={onSelect}
      className={cn(
        "flex items-start gap-3 rounded-(--radius-inner) p-3 text-left ring-1 transition-colors",
        selected ? "bg-primary/8 ring-primary" : "ring-border hover:bg-accent",
      )}
    >
      <span className={cn("mt-0.5 grid size-4 shrink-0 place-items-center rounded-full ring-1", selected ? "bg-primary ring-primary" : "ring-border")}>
        {selected && <span className="size-1.5 rounded-full bg-primary-foreground" />}
      </span>
      <span className="min-w-0 flex-1 text-sm">
        <span className="block font-medium">{title}</span>
        <span className={cn("block", warn ? "text-amber-700 dark:text-amber-400" : "text-muted-foreground")}>{detail}</span>
      </span>
    </button>
  );
}
