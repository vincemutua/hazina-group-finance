"use client";

import { useState } from "react";
import { ArrowDownLeft, ArrowLeftRight, ArrowUpRight } from "lucide-react";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { BentoCard } from "./bento-card";
import { kshParts } from "@/lib/format";
export type TxDirection = "in" | "out" | "transfer";
export type TxStatus = "sorted" | "unsorted";

export type TransactionRow = {
  id: string;
  receipt: string;
  when: string; // preformatted on the server (EAT)
  direction: TxDirection;
  amount: number;
  party: string;
  accountName: string;
  category: string | null;
  status: TxStatus;
};

type Filter = "all" | "in" | "out" | "unsorted";

const filters: { value: Filter; label: string }[] = [
  { value: "all", label: "All" },
  { value: "in", label: "In" },
  { value: "out", label: "Out" },
  { value: "unsorted", label: "Unsorted" },
];

function matches(row: TransactionRow, filter: Filter) {
  switch (filter) {
    case "all":
      return true;
    case "in":
      return row.direction === "in";
    case "out":
      return row.direction === "out";
    case "unsorted":
      return row.status === "unsorted";
  }
}

const DIRECTION_COLOR = { in: "var(--series-1)", out: "var(--series-2)" } as const;

const directionIcon = {
  in: ArrowDownLeft,
  out: ArrowUpRight,
  transfer: ArrowLeftRight,
} as const;

export function RecentTransactions({ rows }: { rows: TransactionRow[] }) {
  const [filter, setFilter] = useState<Filter>("all");
  const visible = rows.filter((r) => matches(r, filter));
  const unsortedCount = rows.filter((r) => r.status === "unsorted").length;

  return (
    <BentoCard title="Recent transactions" href="/transactions">
      <Tabs value={filter} onValueChange={(v) => setFilter(v as Filter)}>
        <TabsList className="h-10 w-full rounded-full bg-secondary p-1 sm:w-fit">
          {filters.map((f) => (
            <TabsTrigger
              key={f.value}
              value={f.value}
              className="rounded-full px-4 data-active:bg-primary data-active:text-primary-foreground dark:data-active:border-transparent dark:data-active:bg-primary dark:data-active:text-primary-foreground"
            >
              {f.label}
              {f.value === "unsorted" && unsortedCount > 0 && (
                <span className="tabular opacity-70">{unsortedCount}</span>
              )}
            </TabsTrigger>
          ))}
        </TabsList>
      </Tabs>

      <ul className="-mx-2 -mb-2 flex flex-col">
        {visible.map((row) => {
          const Icon = directionIcon[row.direction];
          const p = kshParts(row.amount);
          return (
            <li
              key={row.id}
              className="flex items-center gap-3 rounded-2xl px-2 py-3 transition-colors hover:bg-accent/60"
            >
              {/* In/out wear the same series colours as the cash-flow chart; transfers stay neutral. */}
              <span
                className="grid size-10 shrink-0 place-items-center rounded-full bg-secondary"
                style={
                  row.direction === "transfer"
                    ? undefined
                    : {
                        background: `color-mix(in oklab, ${DIRECTION_COLOR[row.direction]} 16%, transparent)`,
                        color: DIRECTION_COLOR[row.direction],
                      }
                }
              >
                <Icon className="size-4.5" />
              </span>

              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium">{row.party}</p>
                <p className="truncate text-xs text-muted-foreground">
                  {row.when} · {row.accountName}
                  <span className="hidden sm:inline"> · {row.receipt}</span>
                </p>
              </div>

              <div className="flex shrink-0 flex-col items-end gap-1">
                <span className="text-sm font-semibold tabular">
                  {row.direction === "in" ? "+" : row.direction === "out" ? "−" : ""}
                  {p.whole}
                  <span className="text-[0.75em] opacity-55">{p.decimals}</span>
                </span>
                {row.status === "unsorted" ? (
                  <span className="rounded-full bg-primary/15 px-2 py-0.5 text-[11px] font-medium text-primary">
                    Unsorted
                  </span>
                ) : (
                  <span className="rounded-full bg-secondary px-2 py-0.5 text-[11px] text-muted-foreground">
                    {row.category}
                  </span>
                )}
              </div>
            </li>
          );
        })}
        {visible.length === 0 && (
          <li className="px-2 py-6 text-center text-sm text-muted-foreground">Nothing here.</li>
        )}
      </ul>
    </BentoCard>
  );
}
