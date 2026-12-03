"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { LoaderCircle, Lock, Plus, Sparkles, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { formatKsh } from "@/lib/format";
import { suggestFee, type ServiceLine } from "@/lib/activities/fee";
import { saveActivity } from "@/lib/activities/actions";
import { cardClass, chip, inputClass, primaryButton, toCents, toKshInput } from "@/components/forms/styles";

type Kind = "registration" | "activity";
type Line = { key: number; name: string; basis: ServiceLine["basis"]; amount: string };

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
  services: { name: string; basis: ServiceLine["basis"]; plannedAmount: number }[];
};

const FIELD_ERRORS = ["name", "activityDate", "collectionStart", "deadline", "feePerMember", "expectedHeadcount", "churchSupportAmount", "services"];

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
    (initial?.services ?? []).map((s, i) => ({ key: i, name: s.name, basis: s.basis, amount: toKshInput(s.plannedAmount) })),
  );
  const [error, setError] = useState<{ field?: string; message: string } | null>(null);

  const services: ServiceLine[] = useMemo(
    () => (kind === "registration" ? [] : lines.filter((l) => l.name.trim() || l.amount).map((l) => ({ name: l.name, basis: l.basis, plannedAmount: toCents(l.amount) }))),
    [kind, lines],
  );
  const headcountNumber = headcount ? Number(headcount) : null;
  const suggested = suggestFee({ services, expectedHeadcount: headcountNumber, churchSupportAmount: toCents(support) });
  const fixed = services.filter((s) => s.basis === "total").reduce((t, s) => t + s.plannedAmount, 0);
  const perMember = services.filter((s) => s.basis === "per_member").reduce((t, s) => t + s.plannedAmount, 0);

  const setLine = (key: number, patch: Partial<Line>) => setLines((ls) => ls.map((l) => (l.key === key ? { ...l, ...patch } : l)));
  const addLine = (basis: ServiceLine["basis"], preset = "") =>
    setLines((ls) => [...ls, { key: (ls.at(-1)?.key ?? 0) + 1, name: preset, basis, amount: "" }]);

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
        <section className={cardClass}>
          <div>
            <h2 className="text-sm font-medium">Budget <span className="font-normal text-muted-foreground">(optional)</span></h2>
            <p className="mt-0.5 text-xs text-muted-foreground">Used to suggest the amount per member, and later to compare spending with the plan.</p>
          </div>

          {lines.length > 0 && (
            <ul className="flex flex-col gap-3">
              {lines.map((l) => (
                <li key={l.key} className="grid grid-cols-[minmax(0,1fr)_auto] gap-2 sm:grid-cols-[minmax(0,1fr)_auto_9rem_auto] sm:items-center">
                  <input value={l.name} onChange={(e) => setLine(l.key, { name: e.target.value })} placeholder="e.g. Transport" aria-label="Budget line" className={inputClass} />
                  <button type="button" onClick={() => setLines((ls) => ls.filter((x) => x.key !== l.key))} aria-label={`Remove ${l.name || "budget line"}`} className="grid size-11 place-items-center rounded-full text-muted-foreground ring-1 ring-border hover:bg-accent sm:order-last">
                    <X className="size-4" />
                  </button>
                  <div role="radiogroup" aria-label={`${l.name || "Line"}: how it's priced`} className="col-span-1 grid grid-cols-2 gap-1 rounded-full bg-secondary p-1 sm:col-auto">
                    {(["total", "per_member"] as const).map((b) => (
                      <button key={b} type="button" role="radio" aria-checked={l.basis === b} onClick={() => setLine(l.key, { basis: b })} className={cn("h-9 rounded-full px-3 text-xs font-medium whitespace-nowrap", l.basis === b ? "bg-card shadow-sm ring-1 ring-border" : "text-muted-foreground")}>
                        {b === "total" ? "Fixed total" : "Per member"}
                      </button>
                    ))}
                  </div>
                  <div className="flex h-11 items-center gap-2 rounded-(--radius-inner) px-3.5 ring-1 ring-border focus-within:ring-2 focus-within:ring-ring">
                    <span className="text-sm text-muted-foreground">Ksh</span>
                    <input value={l.amount} onChange={(e) => setLine(l.key, { amount: e.target.value.replace(/[^\d.]/g, "") })} inputMode="decimal" placeholder="0" aria-label={`${l.name || "Line"} amount`} className="w-full min-w-0 bg-transparent text-base outline-none md:text-sm" />
                  </div>
                </li>
              ))}
            </ul>
          )}
          {err("services")}

          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={() => addLine("total", "Transport")} className={chip(false)}><Plus className="size-4" /> Transport</button>
            <button type="button" onClick={() => addLine("per_member", "Food")} className={chip(false)}><Plus className="size-4" /> Food</button>
            <button type="button" onClick={() => addLine("total", "Venue")} className={chip(false)}><Plus className="size-4" /> Venue</button>
            <button type="button" onClick={() => addLine("total")} className={chip(false)}><Plus className="size-4" /> Other line</button>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="flex flex-col gap-2">
              <label htmlFor="headcount" className="text-sm font-medium">Expected headcount</label>
              <input id="headcount" value={headcount} onChange={(e) => setHeadcount(e.target.value.replace(/\D/g, ""))} inputMode="numeric" placeholder="e.g. 30" aria-invalid={error?.field === "expectedHeadcount" || undefined} className={inputClass} />
              {err("expectedHeadcount") ?? <p className="text-xs text-muted-foreground">Shares the fixed costs between members.</p>}
            </div>
            <div className="flex flex-col gap-2">
              <label htmlFor="support" className="text-sm font-medium">Church support <span className="font-normal text-muted-foreground">(optional)</span></label>
              <div className="flex h-11 items-center gap-2 rounded-(--radius-inner) px-3.5 ring-1 ring-border focus-within:ring-2 focus-within:ring-ring">
                <span className="text-sm text-muted-foreground">Ksh</span>
                <input id="support" value={support} onChange={(e) => setSupport(e.target.value.replace(/[^\d.]/g, ""))} inputMode="decimal" placeholder="0" className="w-full min-w-0 bg-transparent text-base outline-none md:text-sm" />
              </div>
              {err("churchSupportAmount") ?? <p className="text-xs text-muted-foreground">Reduces what each member pays.</p>}
            </div>
          </div>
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
              Suggested {formatKsh(suggested, { decimals: false })}
              <span className="text-xs">
                ({fixed ? `${formatKsh(fixed, { decimals: false })} fixed ÷ ${headcountNumber}` : ""}
                {fixed && perMember ? " + " : ""}
                {perMember ? `${formatKsh(perMember, { decimals: false })} each` : ""}
                {toCents(support) ? ` − church support` : ""}, rounded up to Ksh 50)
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
