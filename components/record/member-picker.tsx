"use client";

import { useMemo, useState } from "react";
import { Check, Plus, Search, X } from "lucide-react";
import type { RecordPerson } from "@/lib/data/record";
import { Avatar } from "@/components/cards/card";
import { inputClass } from "@/components/forms/controls";
import { cn } from "@/lib/utils";

/**
 * Pick the member(s) a third-party payment covers (siblings, cousins…), or add someone new.
 * Members who have already paid for the chosen event are shown but can't be picked.
 */
export function MemberPicker({
  people,
  selected,
  newNames,
  paidIds,
  onChange,
}: {
  people: RecordPerson[];
  selected: number[];
  newNames: string[];
  paidIds: number[];
  onChange: (ids: number[], newNames: string[]) => void;
}) {
  const [q, setQ] = useState("");
  const shown = useMemo(() => {
    const s = q.trim().toLowerCase();
    return (s ? people.filter((p) => p.name.toLowerCase().includes(s)) : people).slice(0, 60);
  }, [q, people]);
  const byId = new Map(people.map((p) => [p.id, p]));
  const toggle = (id: number) => onChange(selected.includes(id) ? selected.filter((x) => x !== id) : [...selected, id], newNames);
  const canAdd = q.trim().length >= 2 && !people.some((p) => p.name.toLowerCase() === q.trim().toLowerCase()) && !newNames.includes(q.trim());

  return (
    <div className="flex flex-col gap-3">
      {(selected.length > 0 || newNames.length > 0) && (
        <ul className="flex flex-wrap gap-2" aria-label="Covered by this payment">
          {selected.map((id) => (
            <li key={id}>
              <button type="button" onClick={() => toggle(id)} className="inline-flex h-8 items-center gap-1.5 rounded-full bg-primary/12 pr-2 pl-3 text-sm font-medium text-primary">
                {byId.get(id)?.name} <X className="size-3.5" aria-label="Remove" />
              </button>
            </li>
          ))}
          {newNames.map((n) => (
            <li key={n}>
              <button
                type="button"
                onClick={() => onChange(selected, newNames.filter((x) => x !== n))}
                className="inline-flex h-8 items-center gap-1.5 rounded-full bg-warning/15 pr-2 pl-3 text-sm font-medium text-warning"
              >
                {n} · new <X className="size-3.5" aria-label="Remove" />
              </button>
            </li>
          ))}
        </ul>
      )}
      <div className="relative">
        <Search className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted-foreground" />
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search members" className={cn(inputClass, "pl-10")} aria-label="Search members" />
      </div>
      <ul className="flex max-h-72 flex-col divide-y divide-border overflow-y-auto rounded-(--radius-inner) ring-1 ring-border">
        {canAdd && (
          <li>
            <button
              type="button"
              onClick={() => {
                onChange(selected, [...newNames, q.trim()]);
                setQ("");
              }}
              className="flex w-full items-center gap-3 px-3.5 py-2.5 text-left text-sm hover:bg-accent"
            >
              <span className="grid size-9 place-items-center rounded-full bg-primary/12 text-primary">
                <Plus className="size-4" />
              </span>
              Add &ldquo;{q.trim()}&rdquo; as a new member
            </button>
          </li>
        )}
        {shown.map((p) => {
          const paid = paidIds.includes(p.id);
          const on = selected.includes(p.id);
          return (
            <li key={p.id}>
              <button
                type="button"
                disabled={paid}
                onClick={() => toggle(p.id)}
                aria-pressed={on}
                className={cn("flex w-full items-center gap-3 px-3.5 py-2 text-left text-sm transition-colors hover:bg-accent disabled:cursor-not-allowed disabled:opacity-50", on && "bg-primary/8")}
              >
                <Avatar name={p.name} />
                <span className="min-w-0 flex-1 truncate">
                  {p.name}
                  {p.role !== "member" && <span className="ml-1.5 text-xs text-muted-foreground capitalize">{p.role}</span>}
                </span>
                {paid ? (
                  <span className="text-xs text-muted-foreground">Paid</span>
                ) : (
                  <span className={cn("grid size-5 place-items-center rounded-full ring-1 ring-border", on && "bg-primary text-primary-foreground ring-primary")}>
                    {on && <Check className="size-3.5" />}
                  </span>
                )}
              </button>
            </li>
          );
        })}
        {!shown.length && !canAdd && <li className="px-3.5 py-3 text-sm text-muted-foreground">No one by that name.</li>}
      </ul>
    </div>
  );
}
