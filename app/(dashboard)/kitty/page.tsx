import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { AlertTriangle, ArrowDownLeft, ArrowUpRight, ChevronRight, Plus } from "lucide-react";
import { getKittyPage, type KittyPage } from "@/lib/data/kitty";
import type { KittyEntry } from "@/lib/services/kitty";
import { formatKsh, formatWhenEAT } from "@/lib/format";
import { cn } from "@/lib/utils";
import { PageHeader, PageSkeleton, headerButton } from "@/components/dashboard/page-header";
import { Money } from "@/components/dashboard/money";

export const metadata: Metadata = { title: "Kitty" };

export default function KittyPageRoute() {
  return (
    <div className="flex flex-col gap-(--space-stack)">
      <PageHeader
        title="Kitty"
        description="The group's reserve: the money not promised to an open activity, and everything that came in or went out."
        back={{ href: "/", label: "Home" }}
      >
        <Link href="/transactions/new" className={headerButton}>
          <Plus className="size-4" /> Add entry
        </Link>
      </PageHeader>
      <Suspense fallback={<PageSkeleton label="Loading the kitty" rows={6} />}>
        <KittyLoader />
      </Suspense>
    </div>
  );
}

async function KittyLoader() {
  const d = await getKittyPage();
  return (
    <div className="flex flex-col gap-(--space-stack)">
      {d.difference !== 0 && (
        <p role="alert" className="flex items-start gap-2 rounded-(--radius-card) bg-destructive/10 p-4 text-sm text-destructive ring-1 ring-destructive/30">
          <AlertTriangle className="mt-0.5 size-4 shrink-0" />
          The history below doesn&apos;t add up to the kitty: {formatKsh(Math.abs(d.difference))} is unexplained. A record may be
          sorted wrongly; check recent entries.
        </p>
      )}
      <div className="grid gap-(--space-grid) lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]">
        <Breakdown d={d} />
        <ThisYear d={d} />
      </div>
      <History entries={d.entries} today={d.today} />
    </div>
  );
}

/** The kitty figure and how it's worked out (requirements §4.6). */
function Breakdown({ d }: { d: KittyPage }) {
  const p = d.position;
  const negative = p.kitty < 0;
  const holding = p.heldFor.filter((h) => h.held > 0);
  return (
    <section className="flex flex-col gap-(--space-stack) rounded-(--radius-card) bg-primary p-(--space-card) text-primary-foreground">
      <div>
        <h2 className="text-sm font-medium">Kitty</h2>
        <Money cents={p.kitty} className="mt-2 block text-[clamp(2.5rem,10vw,3.5rem)] leading-none" />
        {negative && (
          <p className="mt-2 text-sm font-medium">
            Below zero: more was spent or advanced than the reserve held. Collections still owed will cover it.
          </p>
        )}
      </div>
      <div className="flex flex-col gap-2 border-t border-primary-foreground/15 pt-(--space-stack) text-sm">
        <Line label="Group wallet" cents={p.wallet} />
        <Line label="Cash on hand" cents={p.cashOnHand} />
        <Line label="Held for open activities" cents={-p.held} />
        {holding.map((h) => (
          <Link
            key={h.activityId}
            href={`/activities/${h.activityId}`}
            className="-my-0.5 flex items-center justify-between gap-3 rounded-lg py-0.5 pl-4 text-xs opacity-75 hover:opacity-100"
          >
            <span className="truncate">
              {h.name}: collected {formatKsh(h.collected, { decimals: false })}, spent {formatKsh(h.spent, { decimals: false })}
            </span>
            <span className="shrink-0 tabular">{formatKsh(h.held, { decimals: false })}</span>
          </Link>
        ))}
        {p.notSorted > 0 && (
          <Link href="/transactions" className="flex items-center justify-between gap-3 hover:underline">
            <span className="opacity-75">Payments not yet sorted</span>
            <span className="tabular">−{formatKsh(p.notSorted, { decimals: false })}</span>
          </Link>
        )}
        <div className="flex items-center justify-between gap-3 border-t border-primary-foreground/15 pt-2 font-semibold">
          <span>Kitty</span>
          <span className="tabular">{signed(p.kitty)}</span>
        </div>
      </div>
    </section>
  );
}

function Line({ label, cents }: { label: string; cents: number }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <span className="opacity-75">{label}</span>
      <span className="tabular">{signed(cents)}</span>
    </div>
  );
}

const signed = (cents: number) => (cents < 0 ? "−" : "") + formatKsh(Math.abs(cents), { decimals: false });

function ThisYear({ d }: { d: KittyPage }) {
  const { thisYear: y } = d;
  const net = y.totalIn - y.totalOut;
  return (
    <section className="flex flex-col gap-(--space-stack) rounded-(--radius-card) bg-card p-(--space-card) ring-1 ring-border">
      <header className="flex items-baseline justify-between gap-3">
        <h2 className="text-sm font-medium">{d.year} so far</h2>
        <span className={cn("text-sm font-semibold tabular", net >= 0 ? "text-success" : "text-destructive")}>
          {net >= 0 ? "+" : "−"}
          {formatKsh(Math.abs(net), { decimals: false })}
        </span>
      </header>
      <Totals title="Into the kitty" total={y.totalIn} rows={y.in} />
      <Totals title="Out of the kitty" total={y.totalOut} rows={y.out} />
    </section>
  );
}

function Totals({ title, total, rows }: { title: string; total: number; rows: { label: string; amount: number }[] }) {
  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex items-baseline justify-between gap-3">
        <h3 className="text-xs text-muted-foreground">{title}</h3>
        <span className="text-sm font-semibold tabular">{formatKsh(total, { decimals: false })}</span>
      </div>
      {rows.length === 0 ? (
        <p className="text-sm text-muted-foreground">Nothing yet this year.</p>
      ) : (
        <ul className="flex flex-col gap-1 text-sm">
          {rows.map((r) => (
            <li key={r.label} className="flex items-baseline justify-between gap-3">
              <span className="truncate">{r.label}</span>
              <span className="shrink-0 tabular text-muted-foreground">{formatKsh(r.amount, { decimals: false })}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

const monthLabel = new Intl.DateTimeFormat("en-GB", { timeZone: "Africa/Nairobi", month: "long", year: "numeric" });

function History({ entries, today }: { entries: KittyEntry[]; today: string }) {
  // Group newest first: what applies right now, then by month.
  const groups: { title: string; items: KittyEntry[] }[] = [];
  for (const e of entries) {
    const title = e.at ? monthLabel.format(new Date(e.at)) : "Right now";
    const last = groups.at(-1);
    if (last?.title === title) last.items.push(e);
    else groups.push({ title, items: [e] });
  }
  return (
    <section className="flex flex-col gap-3 rounded-(--radius-card) bg-card p-(--space-card) ring-1 ring-border">
      <header>
        <h2 className="text-sm font-medium">History</h2>
        <p className="text-xs text-muted-foreground">What came in, what was spent and on what. The right column is the kitty after each entry.</p>
      </header>
      {entries.length === 0 ? (
        <p className="py-6 text-center text-sm text-muted-foreground">Nothing has come into or gone out of the kitty yet.</p>
      ) : (
        groups.map((g) => (
          <div key={g.title} className="flex flex-col">
            <h3 className="pt-2 pb-1 text-xs font-medium text-muted-foreground">{g.title}</h3>
            <ul className="-mx-2 flex flex-col">
              {g.items.map((e) => (
                <li key={e.key}>
                  <Row e={e} today={today} />
                </li>
              ))}
            </ul>
          </div>
        ))
      )}
    </section>
  );
}

function Row({ e, today }: { e: KittyEntry; today: string }) {
  const into = e.direction === "in";
  const Icon = into ? ArrowDownLeft : ArrowUpRight;
  const body = (
    <>
      <span className={cn("grid size-10 shrink-0 place-items-center rounded-full", into ? "bg-success/15 text-success" : "bg-secondary")}>
        <Icon className="size-4.5" aria-hidden />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-medium">{e.label}</span>
        <span className="block truncate text-xs text-muted-foreground">
          {e.at ? formatWhenEAT(e.at, today) : e.kind === "advance" ? "Until it closes" : "Waiting in To sort"}
          {e.detail ? ` · ${e.detail}` : ""}
        </span>
      </span>
      <span className="flex shrink-0 flex-col items-end gap-0.5">
        <span className={cn("text-sm font-semibold tabular", into && "text-success")}>
          <span className="sr-only">{into ? "In" : "Out"} </span>
          {into ? "+" : "−"}
          {formatKsh(e.amount, { decimals: false })}
        </span>
        <span className={cn("text-xs tabular", e.balance < 0 ? "text-destructive" : "text-muted-foreground")}>
          <span className="sr-only">Kitty after: </span>
          {signed(e.balance)}
        </span>
      </span>
      {e.activityId && <ChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden />}
    </>
  );
  const row = "flex items-center gap-3 rounded-2xl px-2 py-3";
  return e.activityId ? (
    <Link href={`/activities/${e.activityId}`} className={cn(row, "transition-colors hover:bg-accent/60")}>
      {body}
    </Link>
  ) : (
    <div className={row}>{body}</div>
  );
}
