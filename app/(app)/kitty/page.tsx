import type { Metadata } from "next";
import { Suspense } from "react";
import { getKitty, type KittyFilters } from "@/lib/data/kitty";
import { formatDay, formatKsh } from "@/lib/format";
import { PURPOSES, type Purpose } from "@/lib/validation/schemas";
import { Card, EmptyState, HeroCard, PageHeader, Skeleton } from "@/components/cards/card";
import { Money } from "@/components/cards/money";
import { KittyTrend } from "@/components/charts/trend";
import { CashOnHand, StartingBalance } from "@/components/kitty/cash-on-hand";
import { EntryRow } from "@/components/kitty/entry-row";
import { KittyFilterBar } from "@/components/kitty/filters";

export const metadata: Metadata = { title: "Kitty" };

const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";

export default function KittyPage({ searchParams }: PageProps<"/kitty">) {
  return (
    <div className="flex flex-col gap-(--space-grid)">
      <PageHeader title="Kitty" description="Every shilling in and out of the M-PESA line." />
      <Suspense fallback={<Skeleton className="h-[30rem]" />}>
        <Kitty searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function Kitty({ searchParams }: { searchParams: PageProps<"/kitty">["searchParams"] }) {
  const p = await searchParams;
  const dir = one(p.dir);
  const f: KittyFilters = {
    dir: dir === "in" || dir === "out" ? dir : "all",
    month: /^\d{4}-\d{2}$/.test(one(p.month)) ? one(p.month) : "",
    event: Number(one(p.event)) || null,
    source: (PURPOSES as readonly string[]).includes(one(p.source)) ? (one(p.source) as Purpose) : "",
  };
  const k = await getKitty(f);
  const filtered = f.dir !== "all" || f.month || f.event || f.source;

  return (
    <>
      <div className="grid gap-(--space-grid) lg:grid-cols-[1fr_2fr]">
        <HeroCard>
          <p className="text-sm text-hero-silver">Kitty · on the M-PESA line</p>
          <Money cents={k.kitty} className="text-5xl" decimalsClassName="text-hero-silver" />
          <p className="text-sm text-hero-silver tabular">
            {k.cashOnHand > 0 ? `+ ${formatKsh(k.cashOnHand, { decimals: false })} cash on hand = ${formatKsh(k.kitty + k.cashOnHand, { decimals: false })} in all` : "No cash on hand"}
          </p>
        </HeroCard>
        <KittyTrend months={k.series} />
      </div>

      <div className="grid gap-(--space-grid) lg:grid-cols-[2fr_1fr]">
        <Card
          title={filtered ? `${k.totals.count} ${k.totals.count === 1 ? "entry" : "entries"}` : "Every entry"}
          subtitle={
            <span className="tabular">
              <span className="text-money-in">+{formatKsh(k.totals.in, { decimals: false })}</span> · <span className="text-money-out">−{formatKsh(k.totals.out, { decimals: false })}</span>
              {" · newest first"}
            </span>
          }
        >
          <KittyFilterBar f={f} months={k.months} events={k.events} />
          {k.groups.length ? (
            <div className="flex flex-col gap-4">
              {k.groups.map((g) => (
                <section key={g.day}>
                  <h3 className="sticky top-0 z-10 -mx-1 bg-card px-1 py-1 text-xs font-semibold text-muted-foreground">{formatDay(g.day)}</h3>
                  <div className="flex flex-col divide-y divide-border">
                    {g.entries.map((e) => (
                      <EntryRow key={e.key} e={e} />
                    ))}
                  </div>
                </section>
              ))}
            </div>
          ) : (
            <EmptyState>{filtered ? "Nothing matches these filters." : "Nothing recorded yet. Tap + Record to paste your first M-PESA SMS."}</EmptyState>
          )}
        </Card>

        <div className="flex flex-col gap-(--space-grid)">
          <Card title="Cash on hand" subtitle={k.cashOnHand > 0 ? `${formatKsh(k.cashOnHand, { decimals: false })} not yet deposited` : undefined}>
            <span id="cash" className="sr-only" />
            <CashOnHand cash={k.pendingCash} now={k.now} />
          </Card>
          <Card title="Starting balance" subtitle="What was on the line when you started using Hazina">
            <StartingBalance cents={k.opening} />
          </Card>
        </div>
      </div>
    </>
  );
}
