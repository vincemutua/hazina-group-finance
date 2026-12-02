import { ActivityProgress } from "@/components/dashboard/activity-progress";
import { BalanceHero } from "@/components/dashboard/balance-hero";
import { FlowCard } from "@/components/dashboard/flow-card";
import { IncomeChart } from "@/components/dashboard/income-chart";
import { MpesaLines } from "@/components/dashboard/mpesa-lines";
import { RecentTransactions, type TransactionRow } from "@/components/dashboard/recent-transactions";
import { SpendingGauge } from "@/components/dashboard/spending-gauge";
import { ToSortQueue } from "@/components/dashboard/to-sort-queue";
import { TodaySales } from "@/components/dashboard/today-sales";
import { formatDateTimeEAT, formatLongDateEAT } from "@/lib/format";
import {
  SAMPLE_MONTH_LABEL,
  SAMPLE_TODAY,
  accounts,
  activities,
  dailyBalance,
  groupFunds,
  moneyIn,
  moneyOut,
  monthlyIncome,
  spendingByCategory,
  toSortQueue,
  todaySales,
  transactions,
} from "@/lib/sample-data";

export default function HomePage() {
  const byId = Object.fromEntries(accounts.map((a) => [a.id, a]));

  // Dates are formatted here on the server so client components never reformat them.
  const rows: TransactionRow[] = transactions.map((t) => ({
    id: t.id,
    receipt: t.receipt,
    when: formatDateTimeEAT(t.occurredAt),
    direction: t.direction,
    amount: t.amount,
    party: t.party,
    accountName: byId[t.account]!.name,
    category: t.category,
    status: t.status,
  }));

  const queue = toSortQueue.map((t) => ({
    id: t.id,
    party: t.party,
    amount: t.amount,
    when: formatDateTimeEAT(t.occurredAt),
  }));

  return (
    <div className="flex flex-col gap-4 md:gap-5">
      <div className="flex flex-wrap items-end justify-between gap-3 pt-2 pb-1">
        <div>
          <p className="text-sm text-muted-foreground">{formatLongDateEAT(SAMPLE_TODAY)}</p>
          <h1 className="text-2xl font-semibold tracking-tight md:text-3xl">Habari, Treasurer</h1>
        </div>
        <div className="flex items-center gap-2">
          <span className="rounded-full border border-dashed border-foreground/25 px-3 py-1.5 text-xs font-medium text-muted-foreground">
            Sample data
          </span>
          <span className="rounded-full bg-card px-3 py-1.5 text-xs font-medium ring-1 ring-border">
            {SAMPLE_MONTH_LABEL}
          </span>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 md:gap-5 lg:grid-cols-12">
        {/* Row 1 */}
        <div className="lg:col-span-5">
          <BalanceHero
            total={groupFunds}
            tillBalance={byId.till!.balance}
            generalBalance={byId.general!.balance}
            cashBalance={byId.cash!.balance}
            series={dailyBalance}
          />
        </div>
        <div className="grid grid-cols-2 gap-4 md:gap-5 lg:col-span-3 lg:grid-cols-1">
          <FlowCard kind="in" current={moneyIn.current} previous={moneyIn.previous} />
          <FlowCard kind="out" current={moneyOut.current} previous={moneyOut.previous} />
        </div>
        <div className="lg:col-span-4 [&>section]:h-full">
          <ToSortQueue items={queue} />
        </div>

        {/* Row 2 */}
        <div className="lg:col-span-8">
          <IncomeChart data={monthlyIncome} />
        </div>
        <div className="lg:col-span-4 [&>section]:h-full">
          <SpendingGauge categories={spendingByCategory} />
        </div>

        {/* Row 3 */}
        <div className="lg:col-span-8">
          <RecentTransactions rows={rows} />
        </div>
        <div className="flex flex-col gap-4 md:gap-5 lg:col-span-4">
          <TodaySales {...todaySales} />
          <ActivityProgress activities={activities} />
          <MpesaLines lines={accounts.filter((a) => a.id !== "cash")} />
        </div>
      </div>
    </div>
  );
}
