"use client";

import { useMemo, useState } from "react";
import { Check, Search } from "lucide-react";
import { cn } from "@/lib/utils";
import { normalizeName } from "@/lib/names";
import { inputClass } from "@/components/forms/styles";
import type { MemberOption } from "@/lib/data/members";

/** Search and tick members. Picked members stay listed first. */
export function MemberPicker({
  members,
  value,
  onChange,
  invalid,
  label = "Members",
}: {
  members: MemberOption[];
  value: number[];
  onChange: (ids: number[]) => void;
  invalid?: boolean;
  label?: string;
}) {
  const [query, setQuery] = useState("");
  const picked = useMemo(() => new Set(value), [value]);
  const shown = useMemo(() => {
    const q = normalizeName(query);
    const match = members.filter((m) => !q || normalizeName(m.name).includes(q));
    return [...match.filter((m) => picked.has(m.id)), ...match.filter((m) => !picked.has(m.id))].slice(0, 60);
  }, [members, query, picked]);

  const toggle = (id: number) => onChange(picked.has(id) ? value.filter((v) => v !== id) : [...value, id]);

  return (
    <div className="flex flex-col gap-2">
      <div className="relative">
        <Search className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted-foreground" />
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search members"
          aria-label={`Search ${label.toLowerCase()}`}
          aria-invalid={invalid || undefined}
          className={cn(inputClass, "pl-10")}
        />
      </div>
      <ul role="group" aria-label={label} className="flex max-h-72 flex-col gap-px overflow-y-auto rounded-(--radius-inner) bg-border ring-1 ring-border">
        {shown.map((m) => {
          const on = picked.has(m.id);
          return (
            <li key={m.id}>
              <button
                type="button"
                role="checkbox"
                aria-checked={on}
                onClick={() => toggle(m.id)}
                className={cn("flex w-full items-center gap-3 bg-card px-3.5 py-2.5 text-left text-sm transition-colors hover:bg-accent", on && "bg-primary/10")}
              >
                <span className={cn("grid size-5 shrink-0 place-items-center rounded-md ring-1", on ? "bg-primary text-primary-foreground ring-primary" : "ring-border")}>
                  {on && <Check className="size-3.5" />}
                </span>
                {m.name}
              </button>
            </li>
          );
        })}
        {shown.length === 0 && <li className="bg-card px-3.5 py-3 text-sm text-muted-foreground">No members match.</li>}
      </ul>
      <p className="text-xs text-muted-foreground">{value.length ? `${value.length} picked` : "None picked yet"}</p>
    </div>
  );
}
