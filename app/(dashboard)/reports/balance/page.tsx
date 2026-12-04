import type { Metadata } from "next";
import { Suspense } from "react";
import { getBalancePage } from "@/lib/data/balance";
import { eatDate, eatLocal } from "@/lib/data/time";
import { formatWhenEAT } from "@/lib/format";
import { PageHeader } from "@/components/dashboard/page-header";
import { BalanceCheckForm, BalanceHistory } from "@/components/balance/balance-check";

export const metadata: Metadata = { title: "Balance check" };

export default function BalancePage() {
  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-(--space-stack)">
      <PageHeader
        title="Balance check"
        description="Type the real M-PESA balance (or count the cash). Hazina compares it with what's recorded, so nothing is missed before the leaders' meeting."
        back={{ href: "/reports", label: "Reports" }}
      />
      <Suspense fallback={<div className="h-[28rem] animate-pulse rounded-(--radius-card) bg-card ring-1 ring-border" aria-busy aria-label="Loading balance checks" />}>
        <BalanceLoader />
      </Suspense>
    </div>
  );
}

async function BalanceLoader() {
  const d = await getBalancePage(); // signed-in check + request time
  const now = new Date();
  const today = eatDate(now);
  const when = Object.fromEntries(d.checks.map((c) => [c.id, formatWhenEAT(c.checkedAt, today)]));
  return (
    <>
      <BalanceCheckForm now={eatLocal(now)} hazina={{ wallet: d.wallet, cash: d.cashOnHand }} />
      <BalanceHistory checks={d.checks} when={when} />
    </>
  );
}
