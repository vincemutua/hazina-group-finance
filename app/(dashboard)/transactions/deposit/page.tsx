import type { Metadata } from "next";
import { Suspense } from "react";
import { getUndepositedCash } from "@/lib/data/entries";
import { eatDate, eatLocal } from "@/lib/data/time";
import { formatWhenEAT } from "@/lib/format";
import { PageHeader } from "@/components/dashboard/page-header";
import { DepositForm } from "@/components/entries/deposit-form";

export const metadata: Metadata = { title: "Cash deposit" };

export default function DepositPage({ searchParams }: PageProps<"/transactions/deposit">) {
  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-(--space-stack)">
      <PageHeader
        title="Cash deposit"
        description="Cash taken to the group line. Pick the cash entries it covers."
        back={{ href: "/transactions/new", label: "Add entry" }}
      />
      <Suspense fallback={<div className="h-[28rem] animate-pulse rounded-(--radius-card) bg-card ring-1 ring-border" aria-busy aria-label="Loading cash entries" />}>
        <DepositLoader searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

/** Filled in from a pasted deposit SMS (entry form): receipt, amount in cents, "YYYY-MM-DDTHH:mm", balance after. */
type Prefill = { receipt?: string; amount?: number; at?: string; balance?: number };

async function DepositLoader({ searchParams }: { searchParams: PageProps<"/transactions/deposit">["searchParams"] }) {
  const entries = await getUndepositedCash(); // signed-in check + request time
  const q = await searchParams;
  const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);
  const int = (v: string | undefined) => (v && /^\d+$/.test(v) ? Number(v) : undefined);
  const at = one(q.at);
  const prefill: Prefill = {
    receipt: one(q.receipt)?.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 10) || undefined,
    amount: int(one(q.amount)),
    at: at && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(at) ? at : undefined,
    balance: int(one(q.balance)),
  };
  const now = new Date();
  const today = eatDate(now);
  const when = Object.fromEntries(entries.map((e) => [e.id, formatWhenEAT(e.occurredAt, today)]));
  return <DepositForm entries={entries} when={when} now={eatLocal(now)} prefill={prefill} />;
}
