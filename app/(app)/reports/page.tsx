import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { connection } from "next/server";
import { AlertTriangle, CheckCircle2, ChevronLeft, ChevronRight, Download, FileSpreadsheet } from "lucide-react";
import { getReport } from "@/lib/data/reports";
import { eatMonth, formatKsh, formatMonth, formatWhen, shiftMonth } from "@/lib/format";
import type { MonthlySheet, RangeReport } from "@/lib/reports/sheet";
import { buttonQuiet, Card, HeroCard, PageHeader, Skeleton, StatTile } from "@/components/cards/card";
import { Money } from "@/components/cards/money";
import { InOutBars, KittyArea } from "@/components/charts/trend";
import { SpendingDonut } from "@/components/events/spending-donut";
import { BalanceCheckForm } from "@/components/reports/balance-check";
import { SourceBars } from "@/components/reports/source-bars";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Reports" };

const RANGES = [1, 3, 6, 12] as const;
type Range = (typeof RANGES)[number];
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";

export default function ReportsPage({ searchParams }: PageProps<"/reports">) {
  return (
    <div className="flex flex-col gap-(--space-grid)">
      <PageHeader title="Reports" description="Number sheets for the leaders' meeting." />
      <Suspense fallback={<Skeleton className="h-[32rem]" />}>
        <Reports searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function Reports({ searchParams }: { searchParams: PageProps<"/reports">["searchParams"] }) {
  const p = await searchParams;
  await connection(); // "this month" is read at request time, never baked in while prerendering
  const latest = eatMonth();
  const asked = one(p.month);
  const month = /^\d{4}-\d{2}$/.test(asked) && asked <= latest ? asked : latest;
  const range = (RANGES as readonly number[]).includes(Number(one(p.range))) ? (Number(one(p.range)) as Range) : 1;
  const href = (m: string, r: Range) => `/reports?month=${m}${r === 1 ? "" : `&range=${r}`}`;
  const r = await getReport(month, range);
  const exportHref = (format: "pdf" | "xlsx") => `/api/reports/export?month=${month}&range=${range}&format=${format}`;

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Link href={href(shiftMonth(month, -1), range)} aria-label="Previous month" className="grid size-9 place-items-center rounded-full bg-card ring-1 ring-border hover:bg-accent">
            <ChevronLeft className="size-4" />
          </Link>
          <p className="min-w-40 text-center text-sm font-semibold">
            {range === 1 ? formatMonth(month) : `${formatMonth(shiftMonth(month, 1 - range), { short: true })} – ${formatMonth(month, { short: true })}`}
          </p>
          {month < latest ? (
            <Link href={href(shiftMonth(month, 1), range)} aria-label="Next month" className="grid size-9 place-items-center rounded-full bg-card ring-1 ring-border hover:bg-accent">
              <ChevronRight className="size-4" />
            </Link>
          ) : (
            <span className="grid size-9 place-items-center rounded-full text-muted-foreground/40" aria-hidden>
              <ChevronRight className="size-4" />
            </span>
          )}
        </div>
        <nav aria-label="Report length" className="flex gap-1 rounded-full bg-secondary p-1 ring-1 ring-border">
          {RANGES.map((x) => (
            <Link
              key={x}
              href={href(month, x)}
              aria-current={x === range ? "page" : undefined}
              className={cn("flex h-8 items-center rounded-full px-3 text-sm font-medium", x === range ? "bg-card shadow-sm ring-1 ring-border" : "text-muted-foreground hover:text-foreground")}
            >
              {x === 1 ? "Month" : `${x} months`}
            </Link>
          ))}
        </nav>
        <div className="flex gap-2">
          <a href={exportHref("pdf")} className={buttonQuiet}>
            <Download className="size-4" /> PDF
          </a>
          <a href={exportHref("xlsx")} className={buttonQuiet}>
            <FileSpreadsheet className="size-4" /> Excel
          </a>
        </div>
      </div>

      {r.kind === "month" ? <Month s={r.sheet} saved={r.saved?.generatedAt ?? null} current={r.current} /> : <RollUp r={r.report} />}
    </>
  );
}

function KittyLine({ opening, closing, moneyIn, moneyOut, cashHeld, label }: { opening: number; closing: number; moneyIn: number; moneyOut: number; cashHeld: number; label: string }) {
  return (
    <HeroCard>
      <p className="text-sm text-hero-silver">{label}</p>
      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <Money cents={opening} decimals={false} className="text-2xl text-hero-silver" />
        <span className="text-hero-silver">→</span>
        <Money cents={closing} className="text-4xl md:text-5xl" decimalsClassName="text-hero-silver" />
      </div>
      <dl className="mt-auto grid max-w-sm grid-cols-[1fr_auto] gap-x-6 gap-y-1 text-sm tabular">
        <dt className="text-hero-silver">Opening</dt>
        <dd className="text-right">{formatKsh(opening, { decimals: false })}</dd>
        <dt className="text-hero-silver">+ Money in</dt>
        <dd className="text-right text-hero-accent">+{formatKsh(moneyIn, { decimals: false })}</dd>
        <dt className="text-hero-silver">− Money out</dt>
        <dd className="text-right text-money-out">−{formatKsh(moneyOut, { decimals: false })}</dd>
        {cashHeld !== 0 && (
          <>
            <dt className="text-hero-silver">{cashHeld > 0 ? "− Cash held, not yet deposited" : "+ Cash deposited from earlier"}</dt>
            <dd className="text-right">{formatKsh(-cashHeld, { decimals: false, sign: true })}</dd>
          </>
        )}
        <dt className="border-t border-hero-foreground/15 pt-1 font-semibold">Closing</dt>
        <dd className="border-t border-hero-foreground/15 pt-1 text-right font-semibold">
          {formatKsh(closing, { decimals: false })} <span className="text-hero-silver">({formatKsh(closing - opening, { decimals: false, sign: true })})</span>
        </dd>
      </dl>
    </HeroCard>
  );
}

function Month({ s, saved, current }: { s: MonthlySheet; saved: Date | null; current: boolean }) {
  const fees = s.moneyOut.byItem.find((x) => x.item === "M-PESA charges")?.amount ?? 0;
  const unaccounted = s.moneyOut.byItem.find((x) => x.item === "Not yet accounted for")?.amount ?? 0;
  const items = s.moneyOut.byItem.filter((x) => x.item !== "M-PESA charges" && x.item !== "Not yet accounted for");
  return (
    <>
      <p className="text-xs text-muted-foreground">
        {s.partial ? "This month so far. The report is saved automatically on the last day of the month." : saved ? `Saved automatically ${formatWhen(saved)}.` : "Worked out from the records."}
      </p>
      {s.quiet && <p className="rounded-(--radius-card) bg-card p-(--space-card) text-sm font-medium ring-1 ring-border">{s.oneLine}</p>}
      <div className="grid gap-(--space-grid) lg:grid-cols-2">
        <KittyLine label={`Kitty · ${formatMonth(s.month)}`} opening={s.opening} closing={s.closing} moneyIn={s.moneyIn.total} moneyOut={s.moneyOut.total} cashHeld={s.cashOnHand.end - s.cashOnHand.start} />
        <Card title="Balance check" subtitle="Hazina's kitty against the real M-PESA balance">
          <span id="balance" className="sr-only" />
          {s.check ? (
            <div className={cn("flex items-start gap-2 rounded-(--radius-inner) px-3.5 py-3 text-sm", s.check.difference === 0 ? "bg-money-in/10 text-money-in" : "bg-warning/15 text-warning")}>
              {s.check.difference === 0 ? <CheckCircle2 className="mt-0.5 size-4 shrink-0" /> : <AlertTriangle className="mt-0.5 size-4 shrink-0" />}
              <div>
                <p className="font-semibold">{s.check.text}</p>
                <p className="mt-0.5 text-xs opacity-80 tabular">
                  M-PESA {formatKsh(s.check.actual, { decimals: false })} · Hazina {formatKsh(s.check.hazina, { decimals: false })} · checked {formatWhen(s.check.checkedAt)}
                </p>
              </div>
            </div>
          ) : (
            <p className="text-sm text-muted-foreground">Not checked yet.</p>
          )}
          <BalanceCheckForm month={s.month} current={current} />
        </Card>
      </div>
      {!s.quiet && (
        <div className="grid gap-(--space-grid) lg:grid-cols-2">
          <Card title="Money in by source" subtitle={formatKsh(s.moneyIn.total, { decimals: false })}>
            <SourceBars rows={s.moneyIn.bySource} />
          </Card>
          <Card title="Money out by item" subtitle={formatKsh(s.moneyOut.total, { decimals: false })}>
            <SpendingDonut items={items} fees={fees} unaccounted={unaccounted} />
          </Card>
        </div>
      )}
      {s.events.length > 0 && (
        <Card title="Events and collections">
          <div className="overflow-x-auto">
            <table className="w-full text-sm tabular">
              <thead>
                <tr className="text-left text-xs text-muted-foreground">
                  <th className="py-2 font-medium">Name</th>
                  <th className="py-2 text-right font-medium">Paid</th>
                  <th className="py-2 text-right font-medium">Collected</th>
                  <th className="py-2 text-right font-medium">Spent</th>
                  <th className="py-2 text-right font-medium">Result</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {s.events.map((e) => (
                  <tr key={e.id}>
                    <td className="py-2">
                      <Link href={`/events/${e.id}`} className="hover:text-primary hover:underline">
                        {e.name}
                      </Link>
                      {!e.closed && <span className="ml-1.5 text-xs text-muted-foreground">(open)</span>}
                    </td>
                    <td className="py-2 text-right">{e.paidCount}</td>
                    <td className="py-2 text-right text-money-in">+{formatKsh(e.collected, { decimals: false })}</td>
                    <td className="py-2 text-right text-money-out">−{formatKsh(e.spent, { decimals: false })}</td>
                    <td className="py-2 text-right font-medium">{formatKsh(e.result, { decimals: false, sign: true })}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}
    </>
  );
}

function RollUp({ r }: { r: RangeReport }) {
  const last = r.sheets.at(-1)!;
  return (
    <>
      <div className="grid gap-(--space-grid) lg:grid-cols-2">
        <KittyLine
          label={`Kitty · ${formatMonth(r.from, { short: true })} – ${formatMonth(r.to, { short: true })}`}
          opening={r.opening}
          closing={r.closing}
          moneyIn={r.moneyIn.total}
          moneyOut={r.moneyOut.total}
          cashHeld={last.cashOnHand.end - r.sheets[0]!.cashOnHand.start}
        />
        <Card title="Kitty trend" subtitle="At each month's end">
          <KittyArea data={r.trend} className="h-48" />
        </Card>
      </div>
      <div className="grid gap-(--space-grid) lg:grid-cols-3">
        <Card title="In vs out" subtitle="Per month" className="lg:col-span-2">
          <InOutBars data={r.trend} />
        </Card>
        <div className="grid grid-cols-2 gap-(--space-grid) lg:grid-cols-1">
          <StatTile label="Money in">
            <Money cents={r.moneyIn.total} flow="in" decimals={false} />
          </StatTile>
          <StatTile label="Money out">
            <Money cents={r.moneyOut.total} flow="out" decimals={false} />
          </StatTile>
        </div>
      </div>
      <div className="grid gap-(--space-grid) lg:grid-cols-2">
        <Card title="Money in by source">
          <SourceBars rows={r.moneyIn.bySource} />
        </Card>
        <Card title="Money out by item">
          <SourceBars rows={r.moneyOut.byItem} />
        </Card>
      </div>
      <Card title="Month by month" subtitle="Quiet months included">
        <ul className="flex flex-col divide-y divide-border">
          {[...r.sheets].reverse().map((s) => (
            <li key={s.month}>
              <Link href={`/reports?month=${s.month}`} className="flex items-center justify-between gap-3 py-2.5 text-sm hover:text-primary">
                <span className={cn(s.quiet && "text-muted-foreground")}>{s.oneLine}</span>
                {s.check ? (
                  s.check.difference === 0 ? (
                    <CheckCircle2 className="size-4 shrink-0 text-money-in" aria-label="Balanced" />
                  ) : (
                    <AlertTriangle className="size-4 shrink-0 text-warning" aria-label="Check needed" />
                  )
                ) : null}
              </Link>
            </li>
          ))}
        </ul>
      </Card>
    </>
  );
}
