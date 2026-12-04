"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";
import { LoaderCircle, UserPlus, Users } from "lucide-react";
import { cn } from "@/lib/utils";
import { formatKsh } from "@/lib/format";
import { titleCase } from "@/lib/names";
import { addExpected, addRegisteredMembers, setParticipant } from "@/lib/activities/actions";
import type { MemberOption } from "@/lib/data/members";
import { chip, secondaryButton } from "@/components/forms/styles";
import { MemberPicker } from "@/components/members/member-picker";
import { STANDING, type Standing } from "./standing";

/** paidBy: people other than the member who paid toward this (empty when they paid for themselves). */
type Participant = { memberId: number; name: string; standing: Standing; paid: number; balance: number; paidBy: string[] };

const ORDER: Standing[] = ["not_paid", "partial", "late", "paid", "withdrawn"];

export function Participants({
  activityId,
  kind,
  closed,
  participants,
  addable,
}: {
  activityId: number;
  kind: "registration" | "activity";
  closed: boolean;
  participants: Participant[];
  addable: MemberOption[];
}) {
  const [pending, startTransition] = useTransition();
  const [filter, setFilter] = useState<Standing | "all">("all");
  const [adding, setAdding] = useState(false);
  const [picked, setPicked] = useState<number[]>([]);

  const counts = Object.fromEntries(ORDER.map((s) => [s, participants.filter((p) => p.standing === s).length])) as Record<Standing, number>;
  const shown = participants
    .filter((p) => filter === "all" || p.standing === filter)
    .sort((a, b) => ORDER.indexOf(a.standing) - ORDER.indexOf(b.standing) || a.name.localeCompare(b.name));

  const run = (fn: () => Promise<{ ok: boolean; error?: string } & Record<string, unknown>>, done: string | ((r: Record<string, unknown>) => string)) =>
    startTransition(async () => {
      const r = await fn();
      if (!r.ok) return void toast.error(r.error);
      toast.success(typeof done === "string" ? done : done(r));
      setPicked([]);
      setAdding(false);
    });

  return (
    <section className="flex flex-col gap-(--space-stack) rounded-(--radius-card) bg-card p-(--space-card) ring-1 ring-border">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-sm font-medium">Participants</h2>
          <p className="mt-0.5 text-xs text-muted-foreground">Everyone who has paid, plus members you expect to pay, so &ldquo;Not paid&rdquo; is known.</p>
        </div>
        {!closed && kind === "activity" && (
          <div className="flex flex-wrap gap-2">
            <button type="button" disabled={pending} onClick={() => run(() => addRegisteredMembers(activityId), (r) => `${r.added} registered members expected`)} className={secondaryButton}>
              {pending ? <LoaderCircle className="size-4 animate-spin" /> : <Users className="size-4" />} Expect all registered
            </button>
            <button type="button" onClick={() => setAdding((v) => !v)} aria-expanded={adding} className={secondaryButton}>
              <UserPlus className="size-4" /> Add members
            </button>
          </div>
        )}
      </header>

      {adding && (
        <div className="flex flex-col gap-3 rounded-(--radius-inner) bg-secondary/50 p-4 ring-1 ring-border">
          <MemberPicker members={addable} value={picked} onChange={setPicked} label="Members to expect" />
          <button
            type="button"
            disabled={pending || !picked.length}
            onClick={() => run(() => addExpected(activityId, picked), `${picked.length} member${picked.length === 1 ? "" : "s"} added`)}
            className="flex h-10 items-center justify-center gap-2 self-start rounded-full bg-primary px-5 text-sm font-medium text-primary-foreground disabled:opacity-50"
          >
            {pending && <LoaderCircle className="size-4 animate-spin" />} Add {picked.length || ""} as expected
          </button>
        </div>
      )}

      {participants.length > 0 && (
        <div className="flex flex-wrap gap-2" role="group" aria-label="Filter participants">
          <button type="button" aria-pressed={filter === "all"} onClick={() => setFilter("all")} className={chip(filter === "all")}>
            All <span className="tabular opacity-70">{participants.length}</span>
          </button>
          {ORDER.filter((s) => counts[s]).map((s) => (
            <button key={s} type="button" aria-pressed={filter === s} onClick={() => setFilter(s)} className={chip(filter === s)}>
              {STANDING[s].label} <span className="tabular opacity-70">{counts[s]}</span>
            </button>
          ))}
        </div>
      )}

      {participants.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          {kind === "registration" ? "Nobody has paid yet." : "No participants yet. Expect all registered members, or add them one by one."}
        </p>
      ) : (
        <ul className="flex flex-col gap-px overflow-hidden rounded-(--radius-inner) bg-border ring-1 ring-border">
          {shown.map((p) => (
            <li key={p.memberId} className="flex items-center gap-3 bg-card px-3.5 py-3">
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="truncate text-sm font-medium">{p.name}</span>
                {p.paidBy.length > 0 && (
                  <span className="truncate text-xs text-muted-foreground">Paid by {p.paidBy.map(titleCase).join(", ")}</span>
                )}
              </span>
              <span className="hidden text-sm text-muted-foreground tabular sm:block">
                {formatKsh(p.paid, { decimals: false })}
                {p.balance > 0 && p.standing !== "withdrawn" && <> · owes {formatKsh(p.balance, { decimals: false })}</>}
                {p.balance < 0 && <> · over by {formatKsh(-p.balance, { decimals: false })}</>}
              </span>
              <span className={cn("shrink-0 rounded-full px-2.5 py-1 text-xs font-medium", STANDING[p.standing].className)}>{STANDING[p.standing].label}</span>
              {!closed && (p.standing === "not_paid" || p.standing === "withdrawn") && (
                <button
                  type="button"
                  disabled={pending}
                  onClick={() =>
                    run(
                      () => setParticipant(activityId, p.memberId, p.standing === "withdrawn" ? "expected" : "withdrawn"),
                      p.standing === "withdrawn" ? `${p.name} expected again` : `${p.name} marked as not attending`,
                    )
                  }
                  className="shrink-0 rounded-full px-2.5 py-1 text-xs text-muted-foreground ring-1 ring-border hover:bg-accent hover:text-foreground disabled:opacity-50"
                >
                  {p.standing === "withdrawn" ? "Restore" : "Not attending"}
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
