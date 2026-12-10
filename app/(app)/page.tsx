import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { AlertTriangle, CalendarDays, CheckCircle2, FileText, Users } from "lucide-react";
import { getHome } from "@/lib/data/home";
import { formatDay, formatKsh, formatMonth } from "@/lib/format";
import { Card, EmptyState, HeroCard, RoundLink, Skeleton, StatTile } from "@/components/cards/card";
import { Money } from "@/components/cards/money";
import { Sparkline, TrendCards } from "@/components/charts/trend";
import { StatusChip } from "@/components/events/event-card";
import { EntryRow } from "@/components/kitty/entry-row";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Home" };

export default function HomePage() {
  return (
    <Suspense fallback={<HomeSkeleton />}>
      <Home />
    </Suspense>
  );
}

function HomeSkeleton() {
  return (
    <div className="grid gap-(--space-grid) lg:grid-cols-3">
      <Skeleton className="h-56 lg:col-span-2" />
      <Skeleton className="h-56" />
      <Skeleton className="h-72 lg:col-span-2" />
      <Skeleton className="h-72" />
    </div>
  );
}

/** "+12%" against last month, or nothing when last month was zero. */
function pct(now: number, before: number) {
  if (!before) return null;
  const p = Math.round(((now - before) / before) * 100);
  return `${p > 0 ? "+" : p < 0 ? "−" : ""}${Math.abs(p)}% vs last month`;
}

async function Home() {
  const h = await getHome();
  const month = h.thisMonth.month;
  return (
    <div className="grid gap-(--space-grid) lg:grid-cols-3">
      {/* 1. Kitty */}
      <HeroCard className="lg:col-span-2">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-sm text-hero-silver">Kitty · on the M-PESA line</p>
            <BalanceBadge check={h.check} month={month} />
          </div>
          <RoundLink href="/kitty" label="Kitty" className="bg-hero-foreground/10 ring-hero-foreground/15 hover:bg-hero-foreground/20 hover:text-hero-foreground" />
        </div>
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <Money cents={h.kitty} className="text-5xl md:text-6xl" decimalsClassName="text-hero-silver" />
            <p className="mt-2 text-sm text-hero-silver tabular">
              <span className={cn("font-semibold", h.change >= 0 ? "text-hero-accent" : "text-money-out")}>{formatKsh(h.change, { decimals: false, sign: true })}</span> this month
              {h.cashOnHand > 0 && ` · ${formatKsh(h.cashOnHand, { decimals: false })} cash on hand`}
            </p>
          </div>
          <Sparkline values={h.months.slice(-6).map((m) => m.kitty)} label="Kitty over the last six months" className="h-16 w-full max-w-64" />
        </div>
      </HeroCard>

      {/* 2. This month */}
      <div className="grid grid-cols-2 gap-(--space-grid) lg:grid-cols-1">
        <StatTile label={`Money in · ${formatMonth(month, { short: true })}`} note={pct(h.thisMonth.moneyIn, h.lastMonth.moneyIn)}>
          <Money cents={h.thisMonth.moneyIn} flow="in" decimals={false} />
        </StatTile>
        <StatTile label={`Money out · ${formatMonth(month, { short: true })}`} note={pct(h.thisMonth.moneyOut, h.lastMonth.moneyOut)}>
          <Money cents={h.thisMonth.moneyOut} flow="out" decimals={false} />
        </StatTile>
      </div>

      {/* 3, 4. Trends */}
      <div className="grid gap-(--space-grid) md:grid-cols-2 lg:col-span-2">
        <TrendCards months={h.months} />
      </div>

      {/* 5, 6. Events */}
      <div className="flex flex-col gap-(--space-grid)">
        {h.current ? (
          <Card title={h.current.name} subtitle={`${formatDay(h.current.eventDate)}${h.current.venue ? ` · ${h.current.venue}` : ""}`} href={`/events/${h.current.id}`} action={<StatusChip status={h.current.status} />}>
            <div className="flex items-end justify-between gap-3">
              <div>
                <p className="text-xs text-muted-foreground">Collected</p>
                <Money cents={h.current.totals.collected} decimals={false} className="text-3xl" />
              </div>
              <p className="inline-flex items-center gap-1.5 text-sm text-muted-foreground tabular">
                <Users className="size-4" /> {h.current.totals.paidCount} paid
              </p>
            </div>
            <Sparkline values={h.current.series.map((s) => s.total)} color="var(--money-in)" label={`Payments coming in for ${h.current.name}`} className="h-14 w-full" />
          </Card>
        ) : (
          <EmptyState>Nothing is running right now.</EmptyState>
        )}
        <Card title="Upcoming" href="/events?tab=upcoming" hrefLabel="Upcoming events">
          {h.upcoming.length ? (
            <ul className="flex flex-col divide-y divide-border">
              {h.upcoming.map((e) => (
                <li key={e.id}>
                  <Link href={`/events/${e.id}`} className="flex items-center gap-3 py-2.5 hover:text-primary">
                    <span className="grid size-10 shrink-0 place-items-center rounded-(--radius-inner) bg-secondary text-center ring-1 ring-border">
                      <CalendarDays className="size-4" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-medium">{e.name}</span>
                      <span className="block text-xs text-muted-foreground">{formatDay(e.eventDate)}</span>
                    </span>
                    <span className="text-xs text-muted-foreground tabular">{formatKsh(e.amountPerPerson, { decimals: false })}</span>
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-muted-foreground">Nothing planned yet.</p>
          )}
        </Card>
      </div>

      {/* 7. Recent */}
      <Card title="Recent activity" href="/kitty" hrefLabel="Kitty" className="lg:col-span-2">
        {h.recent.length ? (
          <div className="flex flex-col divide-y divide-border">
            {h.recent.map((e) => (
              <EntryRow key={e.key} e={e} showDay />
            ))}
          </div>
        ) : (
          <p className="text-sm text-muted-foreground">Nothing recorded yet. Tap + Record to paste your first M-PESA SMS.</p>
        )}
      </Card>

      <Card title="Reports" subtitle="Monthly sheet, 3, 6 and 12 months, PDF and Excel" href="/reports" hrefLabel="Reports">
        <p className="inline-flex items-center gap-2 text-sm text-muted-foreground">
          <FileText className="size-4" /> {formatMonth(month)} so far: <span className="text-money-in">+{formatKsh(h.thisMonth.moneyIn, { decimals: false })}</span>{" "}
          <span className="text-money-out">−{formatKsh(h.thisMonth.moneyOut, { decimals: false })}</span>
        </p>
      </Card>
    </div>
  );
}

/** 8. "Balanced ✓" or "Check needed" for this month. */
function BalanceBadge({ check, month }: { check: { difference: number; text: string } | null; month: string }) {
  const base = "mt-1.5 inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium";
  if (!check)
    return (
      <Link href={`/reports?month=${month}#balance`} className={cn(base, "bg-hero-foreground/10 text-hero-silver ring-1 ring-hero-foreground/15 hover:text-hero-foreground")}>
        Not checked against M-PESA this month
      </Link>
    );
  return check.difference === 0 ? (
    <span className={cn(base, "bg-hero-accent/15 text-hero-accent")}>
      <CheckCircle2 className="size-3.5" /> Balanced ✓
    </span>
  ) : (
    <Link href={`/reports?month=${month}#balance`} title={check.text} className={cn(base, "bg-warning/20 text-warning")}>
      <AlertTriangle className="size-3.5" /> Check needed
    </Link>
  );
}
