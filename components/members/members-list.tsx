"use client";

import { useMemo, useState } from "react";
import { Search } from "lucide-react";
import { cn } from "@/lib/utils";
import { formatKsh, initials } from "@/lib/format";
import { normalizeName } from "@/lib/names";
import { chip, inputClass } from "@/components/forms/styles";
import type { getMembersData } from "@/lib/data/members";

type Data = Awaited<ReturnType<typeof getMembersData>>;
type Filter = "all" | "not_registered" | "no_payer";

const RELATIONSHIP: Record<string, string> = { self: "pays for self", parent: "parent", guardian: "guardian", sibling: "sibling", other: "relative/other" };

export function MembersList({ data }: { data: Data }) {
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<Filter>("all");

  const shown = useMemo(() => {
    const q = normalizeName(query);
    return data.members.filter((m) => {
      if (filter === "not_registered" && m.registered !== false) return false;
      if (filter === "no_payer" && m.payers.length) return false;
      if (!q) return true;
      return normalizeName(m.fullName).includes(q) || m.payers.some((p) => normalizeName(p.name).includes(q));
    });
  }, [data.members, query, filter]);

  const registered = data.members.filter((m) => m.registered).length;
  const filters: { value: Filter; label: string; count: number }[] = [
    { value: "all", label: "All", count: data.members.length },
    ...(data.registration ? [{ value: "not_registered" as const, label: "Not registered", count: data.members.length - registered }] : []),
    { value: "no_payer", label: "No payer linked", count: data.members.filter((m) => !m.payers.length).length },
  ];

  return (
    <div className="flex flex-col gap-(--space-grid)">
      <div className="grid gap-(--space-grid) sm:grid-cols-3">
        <Stat label="Members" value={String(data.members.length)} />
        <Stat
          label={data.registration ? `Registered for ${data.year}` : "Registration"}
          value={data.registration ? `${registered} of ${data.members.length}` : "None yet"}
          hint={data.registration ? `${data.registration.name} · ${formatKsh(data.registration.fee, { decimals: false })} each` : `Set up this year's registration under Activities`}
        />
        <Stat label="Payers" value={String(data.payerCount)} hint="Members paying for themselves, and parents or guardians" />
      </div>

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <div className="relative sm:max-w-xs sm:flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted-foreground" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search a member or payer"
            aria-label="Search members and payers"
            className={cn(inputClass, "pl-10")}
          />
        </div>
        <div className="flex flex-wrap gap-2" role="group" aria-label="Filter members">
          {filters.map((f) => (
            <button key={f.value} type="button" aria-pressed={filter === f.value} onClick={() => setFilter(f.value)} className={chip(filter === f.value)}>
              {f.label} <span className="tabular opacity-70">{f.count}</span>
            </button>
          ))}
        </div>
      </div>

      {shown.length === 0 ? (
        <p className="rounded-(--radius-card) bg-card p-(--space-card) text-sm text-muted-foreground ring-1 ring-border">
          {data.members.length ? "No members match." : "No members yet. Add the first one, or sort a payment to create members as you go."}
        </p>
      ) : (
        <ul className="flex flex-col gap-px overflow-hidden rounded-(--radius-card) bg-border ring-1 ring-border">
          {shown.map((m) => (
            <li key={m.id} className="flex flex-col gap-2 bg-card px-4 py-3.5 sm:flex-row sm:items-center sm:gap-4">
              <div className="flex min-w-0 flex-1 items-center gap-3">
                <span className="grid size-10 shrink-0 place-items-center rounded-full bg-secondary text-sm font-semibold ring-1 ring-border">
                  {initials(m.fullName)}
                </span>
                <div className="min-w-0">
                  <p className="truncate font-medium">
                    {m.fullName}
                    {!m.active && <span className="ml-2 text-xs font-normal text-muted-foreground">(inactive)</span>}
                  </p>
                  <p className="truncate text-xs text-muted-foreground">
                    {m.payers.length
                      ? m.payers.map((p) => `${p.name}${p.phone ? ` ${p.phone}` : ""} · ${RELATIONSHIP[p.relationship ?? ""] ?? "payer"}`).join("  ·  ")
                      : "No payer linked yet"}
                  </p>
                </div>
              </div>
              {m.registered != null && (
                <span
                  className={cn(
                    "self-start rounded-full px-2.5 py-1 text-xs font-medium sm:self-center",
                    m.registered ? "bg-success/15 text-success" : "bg-secondary text-muted-foreground ring-1 ring-border",
                  )}
                >
                  {m.registered ? "✓ Registered" : "Not registered"}
                </span>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function Stat({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div className="rounded-(--radius-card) bg-card p-(--space-card) ring-1 ring-border">
      <p className="text-sm text-muted-foreground">{label}</p>
      <p className="mt-1 text-2xl font-semibold tracking-tight tabular">{value}</p>
      {hint && <p className="mt-1 text-xs text-muted-foreground">{hint}</p>}
    </div>
  );
}
