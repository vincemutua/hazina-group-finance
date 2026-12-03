import type { Metadata } from "next";
import { Suspense } from "react";
import { getUndepositedCash } from "@/lib/data/entries";
import { eatDate, eatLocal } from "@/lib/data/time";
import { formatWhenEAT } from "@/lib/format";
import { PageHeader } from "@/components/dashboard/page-header";
import { DepositForm } from "@/components/entries/deposit-form";

export const metadata: Metadata = { title: "Cash deposit" };

export default function DepositPage() {
  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-(--space-stack)">
      <PageHeader
        title="Cash deposit"
        description="Cash taken to the group line. Pick the cash entries it covers."
        back={{ href: "/transactions/new", label: "Add entry" }}
      />
      <Suspense fallback={<div className="h-[28rem] animate-pulse rounded-(--radius-card) bg-card ring-1 ring-border" aria-busy aria-label="Loading cash entries" />}>
        <DepositLoader />
      </Suspense>
    </div>
  );
}

async function DepositLoader() {
  const entries = await getUndepositedCash(); // signed-in check + request time
  const now = new Date();
  const today = eatDate(now);
  const when = Object.fromEntries(entries.map((e) => [e.id, formatWhenEAT(e.occurredAt, today)]));
  return <DepositForm entries={entries} when={when} now={eatLocal(now)} />;
}
