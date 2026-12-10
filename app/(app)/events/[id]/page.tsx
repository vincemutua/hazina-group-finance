import type { Metadata } from "next";
import { Suspense } from "react";
import { notFound } from "next/navigation";
import { CalendarDays, MapPin } from "lucide-react";
import { getEventDetail, type EventDetail } from "@/lib/data/events";
import { formatDay, formatKsh, formatWhen } from "@/lib/format";
import { Avatar, Card, Chip, HeroCard, PageHeader, Skeleton, StatTile } from "@/components/cards/card";
import { Money } from "@/components/cards/money";
import { StatusChip, TYPE_LABEL } from "@/components/events/event-card";
import { BudgetCard } from "@/components/events/budget-card";
import { EventActions } from "@/components/events/event-actions";
import { MoneyOutList } from "@/components/events/money-out-list";
import { PaymentsChart } from "@/components/events/payments-chart";
import { SpendingDonut } from "@/components/events/spending-donut";

export const metadata: Metadata = { title: "Event" };

export default function EventPage({ params }: PageProps<"/events/[id]">) {
  return (
    <Suspense fallback={<Skeleton className="h-[32rem]" />}>
      <Event params={params} />
    </Suspense>
  );
}

async function Event({ params }: { params: PageProps<"/events/[id]">["params"] }) {
  const id = Number((await params).id);
  const d = Number.isInteger(id) && id > 0 ? await getEventDetail(id) : null;
  if (!d) notFound();
  const { event: e, totals: t } = d;
  const isCollection = e.type === "collection";
  const open = !e.closedAt && e.state !== "cancelled";

  return (
    <div className="flex flex-col gap-(--space-grid)">
      <PageHeader
        title={e.name}
        back={e.type === "registration" ? { href: "/members", label: "Members" } : { href: `/events?tab=${d.tab}`, label: "Events" }}
        description={
          <span className="flex flex-wrap items-center gap-x-4 gap-y-1">
            <span className="inline-flex items-center gap-1.5">
              <CalendarDays className="size-3.5" /> {formatDay(e.eventDate)}
              {e.originalDate && e.originalDate !== e.eventDate && <span className="line-through opacity-70">{formatDay(e.originalDate, { weekday: false })}</span>}
            </span>
            {e.venue && (
              <span className="inline-flex items-center gap-1.5">
                <MapPin className="size-3.5" /> {e.venue}
              </span>
            )}
            <span className="tabular">
              {e.amountPerPerson === 0 && e.type === "event"
                ? "Free for members"
                : `${formatKsh(e.amountPerPerson, { decimals: false })} ${isCollection ? "guide per person" : "per person"}`}
            </span>
          </span>
        }
      >
        <Chip>{TYPE_LABEL[e.type]}</Chip>
        <StatusChip status={d.status} />
      </PageHeader>

      <div className="grid gap-(--space-grid) md:grid-cols-[1.2fr_2fr]">
        <HeroCard>
          <p className="text-sm text-hero-silver">Collected</p>
          <Money cents={t.collected} className="text-4xl md:text-5xl" decimalsClassName="text-hero-silver" />
          <p className="text-sm text-hero-silver tabular">
            {t.paidCount} {t.paidCount === 1 ? "person has" : "people have"} paid
            {t.fromChurch > 0 && ` · church ${formatKsh(t.fromChurch, { decimals: false })}`}
          </p>
          {e.closedAt && e.kittyBefore != null && e.kittyAfter != null && (
            <div className="mt-auto rounded-(--radius-inner) bg-hero-foreground/8 px-3.5 py-3 text-sm tabular ring-1 ring-hero-foreground/10">
              <p className="text-xs text-hero-silver">Closed {formatWhen(e.closedAt)}</p>
              <p className="mt-1">
                Kitty {formatKsh(e.kittyBefore, { decimals: false })} → <span className="font-semibold">{formatKsh(e.kittyAfter, { decimals: false })}</span>{" "}
                <span className="text-hero-accent">({formatKsh(e.kittyAfter - e.kittyBefore, { decimals: false, sign: true })})</span>
              </p>
            </div>
          )}
        </HeroCard>
        <div className="grid grid-cols-2 gap-(--space-grid) lg:grid-cols-4">
          <StatTile label="Paid">
            <span className="font-semibold tabular">{t.paidCount}</span>
          </StatTile>
          <StatTile label="Spent" note={t.fees ? `incl. ${formatKsh(t.fees, { decimals: false })} M-PESA charges` : undefined}>
            <Money cents={t.spent} decimals={false} flow={t.spent ? "out" : undefined} />
          </StatTile>
          <StatTile label={d.remaining >= 0 ? "Remaining" : "Covered by the kitty"} note={e.closedAt ? "Went to the kitty" : "Goes to the kitty at close"}>
            <Money cents={Math.abs(d.remaining)} decimals={false} />
          </StatTile>
          <StatTile label="Cost per person" note="Spent ÷ people who paid">
            {d.costPerPerson != null && t.spent ? <Money cents={d.costPerPerson} decimals={false} /> : <span className="text-muted-foreground">—</span>}
          </StatTile>
        </div>
      </div>

      {e.type !== "registration" && (
        <EventActions
          id={e.id}
          name={e.name}
          closed={!!e.closedAt}
          state={e.state}
          hasMoney={t.payments > 0 || d.moneyOut.length > 0}
          editable={open}
          closePreview={d.closePreview}
          collected={t.collected}
          spent={t.spent}
        />
      )}

      {e.type !== "registration" && (
        <Card title="Budget" subtitle="Planned against what was actually spent">
          <BudgetCard eventId={e.id} budget={d.budget} compare={d.budgetVsActual} collected={t.collected} fromChurch={t.fromChurch} editable={open} closed={!!e.closedAt} />
        </Card>
      )}

      <div className="grid gap-(--space-grid) lg:grid-cols-2">
        <Card title="Payments over time" subtitle="Running total of money in">
          <PaymentsChart data={d.series} />
        </Card>
        <WhoPaid d={d} />
        <Card title="Money out" subtitle="Who was paid, and what for">
          <MoneyOutList entries={d.moneyOut} providers={d.providers} editable={open} />
        </Card>
        <Card title="Spending by item" subtitle={d.costPerPerson && t.spent ? `Actual cost per person ${formatKsh(d.costPerPerson, { decimals: false })}` : undefined}>
          <SpendingDonut items={d.items.items} fees={d.items.fees} unaccounted={d.items.unaccounted} />
        </Card>
      </div>
    </div>
  );
}

/** Who has paid, oldest to newest. Collections: members and patrons/matrons separately, then the total. */
function WhoPaid({ d }: { d: EventDetail }) {
  const members = d.paid.filter((p) => p.role === "member");
  const patrons = d.paid.filter((p) => p.role !== "member");
  const groups =
    d.event.type === "collection"
      ? [
          { title: "Members", rows: members },
          { title: "Patrons and matrons", rows: patrons },
        ]
      : [{ title: null, rows: d.paid }];
  const sum = (rows: { amount: number }[]) => rows.reduce((s, r) => s + r.amount, 0);

  return (
    <Card title="Who has paid" subtitle={`${d.totals.paidCount} · oldest first`}>
      {d.paid.length === 0 && d.church.length === 0 && d.others.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          {d.event.amountPerPerson === 0 && d.event.type === "event" ? "Free for members. Money from the church shows here once it comes in." : "Nobody yet. Record payments with + Record."}
        </p>
      ) : (
        <div className="flex max-h-[28rem] flex-col gap-4 overflow-y-auto pr-1">
          {groups.map(
            (g) =>
              g.rows.length > 0 && (
                <div key={g.title ?? "all"} className="flex flex-col gap-1">
                  {g.title && (
                    <p className="flex justify-between text-xs font-semibold text-muted-foreground">
                      <span>
                        {g.title} ({g.rows.length})
                      </span>
                      <span className="tabular">{formatKsh(sum(g.rows), { decimals: false })}</span>
                    </p>
                  )}
                  <ol className="flex flex-col divide-y divide-border">
                    {g.rows.map((p, i) => (
                      <li key={`${p.personId}-${i}`} className="flex items-center gap-3 py-2">
                        <Avatar name={p.name} className="size-8" />
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-medium">{p.name}</p>
                          <p className="truncate text-xs text-muted-foreground">
                            {formatWhen(p.paidAt)}
                            {p.method === "cash" && " · cash"}
                            {p.payer && ` · paid by ${p.payer}`}
                          </p>
                        </div>
                        <span className="text-sm font-medium tabular">{formatKsh(p.amount, { decimals: false })}</span>
                      </li>
                    ))}
                  </ol>
                </div>
              ),
          )}
          {d.church.length > 0 && (
            <div className="flex flex-col gap-1">
              <p className="text-xs font-semibold text-muted-foreground">Church support</p>
              {d.church.map((c) => (
                <p key={c.id} className="flex justify-between gap-3 text-sm">
                  <span className="truncate">
                    {c.payer} <span className="text-xs text-muted-foreground">· {formatWhen(c.paidAt)}</span>
                  </span>
                  <span className="tabular">{formatKsh(c.amount, { decimals: false })}</span>
                </p>
              ))}
            </div>
          )}
          {d.others.length > 0 && (
            <div className="flex flex-col gap-1">
              <p className="text-xs font-semibold text-muted-foreground">Other money in</p>
              {d.others.map((c) => (
                <p key={c.id} className="flex justify-between gap-3 text-sm">
                  <span className="truncate">{c.payer}</span>
                  <span className="tabular">{formatKsh(c.amount, { decimals: false })}</span>
                </p>
              ))}
            </div>
          )}
          <p className="flex justify-between border-t border-border pt-2 text-sm font-semibold">
            <span>Total collected</span>
            <span className="tabular">{formatKsh(d.totals.collected, { decimals: false })}</span>
          </p>
        </div>
      )}
    </Card>
  );
}
