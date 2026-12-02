import { Suspense } from "react";
import { ActivityProgress } from "@/components/dashboard/activity-progress";
import { BalanceHero } from "@/components/dashboard/balance-hero";
import { FlowCard } from "@/components/dashboard/flow-card";
import { MpesaLines } from "@/components/dashboard/mpesa-lines";
import { RecentTransactions } from "@/components/dashboard/recent-transactions";
import { ToSortQueue } from "@/components/dashboard/to-sort-queue";
import { TodaySales } from "@/components/dashboard/today-sales";
import { CashFlowChart } from "@/components/viz/cash-flow-chart";
import { IncomeChart } from "@/components/viz/income-chart";
import { SalesHeatmap } from "@/components/viz/sales-heatmap";
import { SpendingBreakdown } from "@/components/viz/spending-breakdown";
import { DashboardSkeleton } from "@/components/dashboard/dashboard-skeleton";
import { getDashboardData } from "@/lib/data/dashboard";
import { formatLongDateEAT } from "@/lib/format";
import { cn } from "@/lib/utils";

/**
 * Bento grid. Column spans per breakpoint:
 *   phone 2 cols · tablet (md) 6 cols · desktop (lg) 12 cols.
 * Gutters and tile padding come from the spacing tokens in globals.css.
 */
const span = {
  hero: "col-span-2 md:col-span-6 lg:col-span-6 lg:row-span-2",
  tile: "col-span-1 md:col-span-3 lg:col-span-3",
  tileWide: "col-span-2 md:col-span-3 lg:col-span-3",
  main: "col-span-2 md:col-span-6 lg:col-span-8",
  side: "col-span-2 md:col-span-6 lg:col-span-4",
} as const;

export default function HomePage() {
  return (
    <Suspense fallback={<DashboardSkeleton />}>
      <Dashboard />
    </Suspense>
  );
}

async function Dashboard() {
  const d = await getDashboardData();
  const lines = [d.accounts.till, d.accounts.general].filter((a) => a != null);

  return (
    <div className="flex flex-col gap-(--space-grid)">
      <div className="flex flex-wrap items-end justify-between gap-3 pt-1 pb-1 md:pt-2">
        <div>
          <p className="text-sm text-muted-foreground">{formatLongDateEAT(d.today + "T12:00:00+03:00")}</p>
          <h1 className="text-2xl font-semibold tracking-tight md:text-3xl">Habari, Treasurer</h1>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-(--space-grid) md:grid-cols-6 lg:grid-cols-12">
        {/* Headline: hero figure + KPI tiles */}
        <div className={span.hero}>
          <BalanceHero
            total={d.groupFunds}
            tillBalance={d.accounts.till?.balance ?? 0}
            generalBalance={d.accounts.general?.balance ?? 0}
            cashBalance={d.accounts.cash?.balance ?? 0}
            series={d.series}
          />
        </div>
        <div className={span.tile}>
          <FlowCard kind="in" {...d.flows.in} trend={d.flowTrend.in} />
        </div>
        <div className={span.tile}>
          <FlowCard kind="out" {...d.flows.out} trend={d.flowTrend.out} />
        </div>
        <div className={span.tileWide}>
          <TodaySales {...d.todaySales} />
        </div>
        <div className={span.tileWide}>
          <ToSortQueue items={d.queue} />
        </div>

        {/* Money over time */}
        <div className={span.main}>
          <CashFlowChart data={d.cashFlow} />
        </div>
        <div className={span.side}>
          <SpendingBreakdown categories={d.spending} />
        </div>

        <div className={span.main}>
          <IncomeChart data={d.incomeBySource} />
        </div>
        <div className={span.side}>
          <ActivityProgress activities={d.activities} />
        </div>

        {/* Activity detail */}
        <div className={span.main}>
          <RecentTransactions rows={d.transactions} />
        </div>
        <div className={cn(span.side, "flex flex-col gap-(--space-grid)")}>
          {/* h-auto: share the column with the M-PESA cards instead of filling it. */}
          <SalesHeatmap weeks={d.heatmap} className="h-auto" />
          <MpesaLines lines={lines.map((a) => ({ id: a.slug, name: a.name, detail: a.detail ?? "", balance: a.balance }))} />
        </div>
      </div>
    </div>
  );
}
