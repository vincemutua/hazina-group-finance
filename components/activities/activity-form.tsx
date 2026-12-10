"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { ChevronDown, LoaderCircle, Lock, Plus, Sparkles, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { formatKsh } from "@/lib/format";
import { budgetTotal, lineTotal, suggestFee, type ServiceLine } from "@/lib/activities/fee";
import { saveActivity } from "@/lib/activities/actions";
import { cardClass, chip, inputClass, primaryButton, toCents, toKshInput } from "@/components/forms/styles";

type Kind = "registration" | "activity";
type Basis = ServiceLine["basis"];
type Line = { key: number; id: number | null; name: string; basis: Basis; amount: string; note: string; supplier: string; open: boolean; locked: boolean };

export type ActivityFormInitial = {
  id: number;
  kind: Kind;
  name: string;
  venue: string | null;
  activityDate: string;
  collectionStart: string;
  deadline: string;
  feePerMember: number;
  expectedHeadcount: number | null;
  churchSupportAmount: number;
  /** `locked`: costs are linked to the item, so it can be edited but not removed. */
  services: { id: number; name: string; basis: Basis; plannedAmount: number; note: string | null; supplier: string | null; locked: boolean }[];
};

const FIELD_ERRORS = ["name", "activityDate", "collectionStart", "deadline", "feePerMember", "expectedHeadcount", "churchSupportAmount", "services"];

/** Common items, added with one tap. Transport and lunch are usually priced per person. */
const PRESETS: { name: string; basis: Basis }[] = [
  { name: "Transport", basis: "per_member" },
  { name: "Lunch", basis: "per_member" },
  { name: "Venue", basis: "total" },
  { name: "Miscellaneous", basis: "total" },
];

const ksh = (cents: number) => formatKsh(cents, { decimals: false });
const amountInput = (v: string) => v.replace(/[^\d.]/g, "");

export function ActivityForm({ initial, today, feeLocked = false }: { initial?: ActivityFormInitial; today: string; feeLocked?: boolean }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [kind, setKind] = useState<Kind>(initial?.kind ?? "activity");
  const [name, setName] = useState(initial?.name ?? "");
  const [venue, setVenue] = useState(initial?.venue ?? "");
  const [activityDate, setActivityDate] = useState(initial?.activityDate ?? "");
  const [collectionStart, setCollectionStart] = useState(initial?.collectionStart ?? today);
  const [deadline, setDeadline] = useState(initial?.deadline ?? "");
  const [headcount, setHeadcount] = useState(initial?.expectedHeadcount ? String(initial.expectedHeadcount) : "");
  const [support, setSupport] = useState(initial?.churchSupportAmount ? toKshInput(initial.churchSupportAmount) : "");
  const [fee, setFee] = useState(initial ? toKshInput(initial.feePerMember) : "");
  const [lines, setLines] = useState<Line[]>(
    (initial?.services ?? []).map((s, i) => ({
      key: i,
      id: s.id,
      name: s.name,
      basis: s.basis,
      amount: toKshInput(s.plannedAmount),
      note: s.note ?? "",
      supplier: s.supplier ?? "",
      open: Boolean(s.note || s.supplier),
      locked: s.locked,
    })),
  );
  const [error, setError] = useState<{ field?: string; message: string } | null>(null);

  const services: ServiceLine[] = useMemo(
    () =>
      kind === "registration"
        ? []
        : lines
            .filter((l) => l.name.trim() || l.amount || l.id != null)
            .map((l) => ({ id: l.id, name: l.name, basis: l.basis, plannedAmount: toCents(l.amount), note: l.note || null, supplier: l.supplier || null })),
    [kind, lines],
  );
  const headcountNumber = headcount ? Number(headcount) : null;
  const supportCents = toCents(support);
  const budget = budgetTotal(services, headcountNumber);
  const suggested = suggestFee({ services, expectedHeadcount: headcountNumber, churchSupportAmount: supportCents });
  const needsHeadcount = services.some((s) => s.basis === "per_member") && !headcountNumber;

  const setLine = (key: number, patch: Partial<Line>) => setLines((ls) => ls.map((l) => (l.key === key ? { ...l, ...patch } : l)));
  const addLine = (basis: Basis, preset = "") =>
    setLines((ls) => [...ls, { key: (ls.at(-1)?.key ?? 0) + 1, id: null, name: preset, basis, amount: "", note: "", supplier: "", open: false, locked: false }]);
  const presets = PRESETS.filter((p) => !lines.some((l) => l.name.trim().toLowerCase() === p.name.toLowerCase()));

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    startTransition(async () => {
      const result = await saveActivity(initial?.id ?? null, {
        kind,
        name,
        venue: venue || null,
        activityDate,
        collectionStart: collectionStart || null,
        deadline,
        feePerMember: fee ? toCents(fee) : null,
        expectedHeadcount: headcountNumber,
        churchSupportAmount: toCents(support),
        services,
      });
      if (!result.ok) {
        setError({ field: result.field, message: result.error });
        toast.error(result.error);
        return;
      }
      toast.success(initial ? "Activity updated" : `${name.trim()} created`);
      router.push(`/activities/${result.activityId}`);
    });
  };

  const err = (field: string) => (error?.field === field ? <p className="text-sm text-destructive" role="alert">{error.message}</p> : null);

  return (
    <form onSubmit={submit} className="flex flex-col gap-(--space-grid)" noValidate>
      <section className={cardClass}>
        <fieldset className="flex flex-col gap-2">
          <legend className="mb-2 text-sm font-medium">Kind</legend>
          <div className="flex flex-wrap gap-2">
            <button type="button" aria-pressed={kind === "activity"} onClick={() => setKind("activity")} className={chip(kind === "activity")}>Activity</button>
            <button type="button" aria-pressed={kind === "registration"} onClick={() => setKind("registration")} className={chip(kind === "registration")}>Yearly registration</button>
          </div>
          <p className="text-xs text-muted-foreground">
            {kind === "registration" ? "A fixed fee for everyone, no budget. Members who pay it form the year's roster." : "Team building, a camp, a party, a mass the group animates…"}
          </p>
        </fieldset>

        <div className="grid gap-4 sm:grid-cols-2">
          <div className="flex flex-col gap-2">
            <label htmlFor="name" className="text-sm font-medium">Name</label>
            <input id="name" value={name} onChange={(e) => setName(e.target.value)} placeholder={kind === "registration" ? `Registration ${today.slice(0, 4)}` : "e.g. Team Building 2026"} autoComplete="off" aria-invalid={error?.field === "name" || undefined} className={inputClass} />
            {err("name")}
          </div>
          {kind === "activity" && (
            <div className="flex flex-col gap-2">
              <label htmlFor="venue" className="text-sm font-medium">Venue <span className="font-normal text-muted-foreground">(optional)</span></label>
              <input id="venue" value={venue} onChange={(e) => setVenue(e.target.value)} placeholder="e.g. Brackenhurst, Limuru" autoComplete="off" className={inputClass} />
            </div>
          )}
        </div>

        <div className="grid gap-4 sm:grid-cols-3">
          <div className="flex flex-col gap-2">
            <label htmlFor="collectionStart" className="text-sm font-medium">Collection starts</label>
            <input id="collectionStart" type="date" value={collectionStart} onChange={(e) => setCollectionStart(e.target.value)} aria-invalid={error?.field === "collectionStart" || undefined} className={inputClass} />
            {err("collectionStart")}
          </div>
          <div className="flex flex-col gap-2">
            <label htmlFor="deadline" className="text-sm font-medium">Payment deadline</label>
            <input id="deadline" type="date" value={deadline} min={collectionStart || undefined} onChange={(e) => setDeadline(e.target.value)} aria-invalid={error?.field === "deadline" || undefined} className={inputClass} />
            {err("deadline")}
          </div>
          <div className="flex flex-col gap-2">
            <label htmlFor="activityDate" className="text-sm font-medium">{kind === "registration" ? "Registration date" : "Activity date"}</label>
            <input id="activityDate" type="date" value={activityDate} min={collectionStart || undefined} onChange={(e) => setActivityDate(e.target.value)} aria-invalid={error?.field === "activityDate" || undefined} className={inputClass} />
            {err("activityDate")}
          </div>
        </div>
      </section>

      {kind === "activity" && (
        <section className={cardClass} aria-labelledby="budget-heading">
          <div className="flex items-start justify-between gap-4">
            <div>
              <h2 id="budget-heading" className="text-sm font-medium">
                Budget <span className="font-normal text-muted-foreground">(optional)</span>
              </h2>
              <p className="mt-0.5 text-xs text-muted-foreground">List the costs the way you would in a notebook. The total works out the amount per member.</p>
            </div>
            <p className="shrink-0 text-right" aria-live="polite">
              <span className="block text-2xl font-semibold tracking-tight tabular">{budget != null && services.length ? ksh(budget) : "–"}</span>
              <span className="text-xs text-muted-foreground">{services.length} {services.length === 1 ? "item" : "items"}</span>
            </p>
          </div>

          <div className="flex flex-col gap-2 sm:max-w-56">
            <label htmlFor="headcount" className="text-sm font-medium">Expected headcount</label>
            <div className="flex h-11 items-center gap-2 rounded-(--radius-inner) px-3.5 ring-1 ring-border focus-within:ring-2 focus-within:ring-ring has-aria-invalid:ring-destructive">
              <input id="headcount" value={headcount} onChange={(e) => setHeadcount(e.target.value.replace(/\D/g, ""))} inputMode="numeric" placeholder="e.g. 35" aria-invalid={error?.field === "expectedHeadcount" || needsHeadcount || undefined} aria-describedby="headcount-hint" className="w-full min-w-0 bg-transparent text-base outline-none md:text-sm" />
              <span className="text-sm text-muted-foreground">people</span>
            </div>
            {err("expectedHeadcount") ?? (
              <p id="headcount-hint" className={cn("text-xs", needsHeadcount ? "text-destructive" : "text-muted-foreground")}>
                {needsHeadcount ? "Needed to total the per-person items." : "Multiplies per-person items and shares the fixed ones."}
              </p>
            )}
          </div>

          {lines.length > 0 && (
            <ul className="flex flex-col divide-y divide-border rounded-(--radius-inner) ring-1 ring-border">
              {lines.map((l) => {
                const cents = toCents(l.amount);
                const total = lineTotal({ basis: l.basis, plannedAmount: cents }, headcountNumber);
                const label = l.name.trim() || "Item";
                return (
                  <li key={l.key} className="flex flex-col gap-2 p-3">
                    <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-2 sm:grid-cols-[minmax(0,1fr)_8.5rem_auto_auto] sm:items-center">
                      <input value={l.name} onChange={(e) => setLine(l.key, { name: e.target.value })} placeholder="Item, e.g. Soda" aria-label="Item" maxLength={60} className={inputClass} />
                      <button
                        type="button"
                        disabled={l.locked}
                        onClick={() => setLines((ls) => ls.filter((x) => x.key !== l.key))}
                        aria-label={l.locked ? `${label} has costs linked, so it can't be removed` : `Remove ${label}`}
                        title={l.locked ? "Costs are linked to this item, so it can't be removed" : undefined}
                        className="grid size-11 place-items-center rounded-full text-muted-foreground ring-1 ring-border hover:bg-accent disabled:opacity-50 sm:order-last"
                      >
                        {l.locked ? <Lock className="size-4" /> : <X className="size-4" />}
                      </button>
                      <div className="flex h-11 items-center gap-2 rounded-(--radius-inner) px-3.5 ring-1 ring-border focus-within:ring-2 focus-within:ring-ring">
                        <span className="text-sm text-muted-foreground">Ksh</span>
                        <input value={l.amount} onChange={(e) => setLine(l.key, { amount: amountInput(e.target.value) })} inputMode="decimal" placeholder="0" aria-label={`${label} amount`} className="w-full min-w-0 bg-transparent text-base outline-none md:text-sm" />
                      </div>
                      <div role="radiogroup" aria-label={`${label}: how it's priced`} className="grid grid-cols-2 gap-1 rounded-full bg-secondary p-1">
                        {(["per_member", "total"] as const).map((b) => (
                          <button key={b} type="button" role="radio" aria-checked={l.basis === b} onClick={() => setLine(l.key, { basis: b })} className={cn("h-9 rounded-full px-3 text-xs font-medium whitespace-nowrap", l.basis === b ? "bg-card shadow-sm ring-1 ring-border" : "text-muted-foreground")}>
                            {b === "total" ? "Fixed total" : "Per person"}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 text-xs text-muted-foreground">
                      <span className="tabular">
                        {l.basis === "per_member" && cents > 0
                          ? total != null
                            ? <>{ksh(cents)} per person × {headcountNumber} = <span className="font-medium text-foreground">{ksh(total)}</span></>
                            : `${ksh(cents)} per person × headcount`
                          : l.note || l.supplier
                            ? [l.note, l.supplier].filter(Boolean).join(" · ")
                            : "\u00a0"}
                      </span>
                      <button type="button" onClick={() => setLine(l.key, { open: !l.open })} aria-expanded={l.open} className="flex items-center gap-1 font-medium text-foreground hover:underline">
                        {l.open ? "Hide details" : "Note or supplier"}
                        <ChevronDown className={cn("size-3.5 transition-transform", l.open && "rotate-180")} />
                      </button>
                    </div>

                    {l.open && (
                      <div className="grid gap-2 sm:grid-cols-2">
                        <input value={l.note} onChange={(e) => setLine(l.key, { note: e.target.value })} placeholder="Note, e.g. 3 crates" aria-label={`${label} note`} maxLength={80} className={inputClass} />
                        <input value={l.supplier} onChange={(e) => setLine(l.key, { supplier: e.target.value })} placeholder="Supplier (optional)" aria-label={`${label} supplier`} maxLength={80} className={inputClass} />
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
          {err("services")}

          <div className="flex flex-wrap gap-2">
            {presets.map((p) => (
              <button key={p.name} type="button" onClick={() => addLine(p.basis, p.name)} className={chip(false)}>
                <Plus className="size-4" /> {p.name}
              </button>
            ))}
            <button type="button" onClick={() => addLine("total")} className={chip(false)}>
              <Plus className="size-4" /> Add item
            </button>
          </div>

          <dl className="flex flex-col gap-2 border-t border-border pt-4 text-sm tabular">
            <div className="flex items-center justify-between gap-4">
              <dt>Budget</dt>
              <dd className="font-medium">{budget != null ? ksh(budget) : "–"}</dd>
            </div>
            <div className="flex items-center justify-between gap-4">
              <dt><label htmlFor="support">Church support <span className="text-muted-foreground">(optional)</span></label></dt>
              <dd className="flex h-10 w-36 items-center gap-1.5 rounded-(--radius-inner) px-3 ring-1 ring-border focus-within:ring-2 focus-within:ring-ring">
                <span className="text-muted-foreground">− Ksh</span>
                <input id="support" value={support} onChange={(e) => setSupport(amountInput(e.target.value))} inputMode="decimal" placeholder="0" aria-invalid={error?.field === "churchSupportAmount" || undefined} className="w-full min-w-0 bg-transparent text-right text-base outline-none md:text-sm" />
              </dd>
            </div>
            {err("churchSupportAmount")}
            <div className="flex items-center justify-between gap-4 border-t border-border pt-2">
              <dt className="font-medium">To collect from members</dt>
              <dd className="font-semibold">{budget != null ? ksh(Math.max(0, budget - supportCents)) : "–"}</dd>
            </div>
          </dl>
        </section>
      )}

      <section className={cardClass}>
        <div className="flex flex-col gap-2">
          <label htmlFor="fee" className="flex items-center gap-1.5 text-sm font-medium">
            Amount per member {feeLocked && <Lock className="size-3.5 text-muted-foreground" aria-label="Locked" />}
          </label>
          <div className="flex h-14 items-center gap-2 rounded-(--radius-inner) px-4 ring-1 ring-border focus-within:ring-2 focus-within:ring-ring has-disabled:opacity-60">
            <span className="text-muted-foreground">Ksh</span>
            <input
              id="fee"
              value={fee}
              disabled={feeLocked}
              onChange={(e) => setFee(e.target.value.replace(/[^\d.]/g, ""))}
              inputMode="decimal"
              placeholder={suggested ? toKshInput(suggested) : "0"}
              aria-invalid={error?.field === "feePerMember" || undefined}
              className="w-full min-w-0 bg-transparent text-2xl font-semibold tracking-tight outline-none placeholder:text-muted-foreground disabled:cursor-not-allowed"
            />
          </div>
          {err("feePerMember")}
          {feeLocked ? (
            <p className="text-xs text-muted-foreground">Collection has started, so the amount is locked. Cover cost changes from the kitty.</p>
          ) : suggested ? (
            <div className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground" aria-live="polite">
              <Sparkles className="size-3.5" />
              Suggested {ksh(suggested)}
              <span className="text-xs">
                ({budget != null && supportCents ? `${ksh(budget)} − ${ksh(supportCents)} support` : ksh(Math.max(0, (budget ?? 0) - supportCents))} ÷ {headcountNumber} people, rounded up to Ksh 50)
              </span>
              {fee !== toKshInput(suggested) && (
                <button type="button" onClick={() => setFee(toKshInput(suggested))} className="rounded-full px-3 py-1 text-xs font-medium text-foreground ring-1 ring-border hover:bg-accent">
                  Use it
                </button>
              )}
            </div>
          ) : (
            <p className="text-xs text-muted-foreground">The same for every member. Locked once collection starts.</p>
          )}
        </div>

        {error && !FIELD_ERRORS.includes(error.field ?? "") && <p className="text-sm text-destructive" role="alert">{error.message}</p>}

        <button type="submit" disabled={pending} className={primaryButton}>
          {pending && <LoaderCircle className="size-4 animate-spin" />} {initial ? "Save changes" : "Create activity"}
        </button>
      </section>
    </form>
  );
}
