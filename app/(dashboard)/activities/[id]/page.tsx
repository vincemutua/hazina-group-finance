import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ArrowLeft, Pencil } from "lucide-react";
import { getActivityDetail, type ActivityDetail } from "@/lib/data/activities";
import { formatCalendarDay, formatKsh } from "@/lib/format";
import { PageSkeleton, headerButtonQuiet } from "@/components/dashboard/page-header";
import { Money } from "@/components/dashboard/money";
import { CollectionMeter, PhaseBadge } from "@/components/activities/phase-badge";
import { ActivityActions } from "@/components/activities/activity-actions";
import { Participants } from "@/components/activities/participants";
import { UNLINKED_SPENDING, budgetItemDetails } from "@/lib/reports/words";

export const metadata: Metadata = { title: "Activity" };

export default function ActivityPage({ params }: PageProps<"/activities/[id]">) {
  return (
    <div className="flex flex-col gap-(--space-stack)">
      <Link href="/activities" className="inline-flex items-center gap-1.5 self-start text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-4" /> Activities
      </Link>
      <Suspense fallback={<PageSkeleton label="Loading activity" rows={5} />}>
        <ActivityLoader params={params} />
      </Suspense>
    </div>
  );
}

async function ActivityLoader({ params }: { params: PageProps<"/activities/[id]">["params"] }) {
  const id = Number((await params).id);
  const d = Number.isInteger(id) && id > 0 ? await getActivityDetail(id) : null;
  if (!d) notFound();
  return <ActivityView d={d} />;
}

function ActivityView({ d }: { d: ActivityDetail }) {
  const { status: s } = d;
  const a = s.activity;
  const closed = a.status === "closed";
  const result = closed ? (a.resultToKitty ?? 0) : s.surplus;

  return (
    <>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-2xl font-semibold tracking-tight md:text-3xl">{a.name}</h1>
            <PhaseBadge phase={s.phase} />
          </div>
          <p className="mt-1 text-sm text-muted-foreground">
            {a.kind === "registration" ? "Yearly registration" : formatCalendarDay(a.activityDate)}
            {a.venue ? ` · ${a.venue}` : ""} · collection {formatCalendarDay(a.collectionStart, { weekday: false })} to{" "}
            {formatCalendarDay(a.deadline, { weekday: false })}
          </p>
        </div>
        {!closed && (
          <Link href={`/activities/${a.id}/edit`} className={headerButtonQuiet}>
            <Pencil className="size-4" /> Edit
          </Link>
        )}
      </div>

      <div className="grid gap-(--space-grid) sm:grid-cols-2 lg:grid-cols-4">
        <Tile label="Amount per member">
          <Money cents={a.feePerMember} className="text-2xl" />
        </Tile>
        <Tile label="Collected" hint={s.expected ? `of ${formatKsh(s.expected, { decimals: false })} expected` : "No participants yet"}>
          <Money cents={s.collected} className="text-2xl" />
          {s.expected > 0 && <CollectionMeter collected={s.fromMembers} expected={s.expected} label={a.name} />}
          {s.otherIncome > 0 && <p className="text-xs text-muted-foreground">incl. {formatKsh(s.otherIncome, { decimals: false })} church support</p>}
        </Tile>
        <Tile label="Spent" hint={s.plannedTotal ? `of ${formatKsh(s.plannedTotal, { decimals: false })} budgeted` : undefined}>
          <Money cents={s.spent} className="text-2xl" />
        </Tile>
        <Tile label={closed ? "Moved to the kitty" : result >= 0 ? "Surplus so far" : "Shortfall so far"}>
          <span className={result >= 0 ? "text-success" : "text-destructive"}>
            {result < 0 && "−"}
            <Money cents={Math.abs(result)} className="text-2xl" />
          </span>
          {closed && a.closedAt && <p className="text-xs text-muted-foreground">Closed {formatCalendarDay(new Date(a.closedAt).toISOString().slice(0, 10), { weekday: false })}</p>}
        </Tile>
      </div>

      {(s.budget.length > 0 || s.unbudgetedSpent > 0) && (
        <section aria-labelledby="budget-heading" className="flex flex-col gap-3 rounded-(--radius-card) bg-card p-(--space-card) ring-1 ring-border">
          <div className="flex items-start justify-between gap-4">
            <div>
              <h2 id="budget-heading" className="text-sm font-medium">Budget</h2>
              {s.budget.length > 0 && (
                <p className="mt-0.5 text-xs text-muted-foreground">
                  {s.budget.length} {s.budget.length === 1 ? "item" : "items"}
                  {a.expectedHeadcount ? ` · ${a.expectedHeadcount} people` : ""}
                </p>
              )}
            </div>
            {s.budget.length > 0 && <Money cents={s.plannedTotal} className="text-2xl" />}
          </div>
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-xs text-muted-foreground">
                <th className="py-2 font-normal">Item</th>
                <th className="py-2 text-right font-normal">Budget</th>
                <th className="py-2 text-right font-normal">Spent</th>
              </tr>
            </thead>
            <tbody className="tabular">
              {s.budget.map((b) => {
                const details = budgetItemDetails(b);
                return (
                  <tr key={b.id} className="border-t border-border align-top">
                    <td className="py-2.5 pr-3">
                      {b.name}
                      {details && <span className="block text-xs text-muted-foreground">{details}</span>}
                    </td>
                    <td className="py-2.5 text-right">{formatKsh(b.planned, { decimals: false })}</td>
                    <td className={`py-2.5 text-right ${b.spent > b.planned ? "text-destructive" : ""}`}>{b.spent ? formatKsh(b.spent, { decimals: false }) : "–"}</td>
                  </tr>
                );
              })}
              {s.unbudgetedSpent > 0 && (
                <tr className="border-t border-border align-top">
                  <td className="py-2.5 pr-3">
                    {UNLINKED_SPENDING}
                    <span className="block text-xs text-muted-foreground">Sent to the organising secretary, M-PESA charges</span>
                  </td>
                  <td className="py-2.5 text-right text-muted-foreground">–</td>
                  <td className="py-2.5 text-right">{formatKsh(s.unbudgetedSpent, { decimals: false })}</td>
                </tr>
              )}
            </tbody>
            {s.budget.length > 0 && (
              <tfoot className="tabular">
                <tr className="border-t-2 border-border font-medium">
                  <td className="py-2.5">Total</td>
                  <td className="py-2.5 text-right">{formatKsh(s.plannedTotal, { decimals: false })}</td>
                  <td className={`py-2.5 text-right ${s.spent > s.plannedTotal ? "text-destructive" : ""}`}>{formatKsh(s.spent, { decimals: false })}</td>
                </tr>
              </tfoot>
            )}
          </table>
        </section>
      )}

      <Participants activityId={a.id} kind={a.kind} closed={closed} participants={s.participants} addable={d.addable} />

      <section className="flex flex-col gap-3 rounded-(--radius-card) bg-card p-(--space-card) ring-1 ring-border">
        <h2 className="text-sm font-medium">{closed ? "Reopen" : "Finish"}</h2>
        <p className="text-xs text-muted-foreground">
          {closed
            ? "Reopen to record late payments or costs; the result is worked out again when you close it."
            : "When the activity is over and its costs are paid, close it: the surplus moves to the kitty, or a shortfall is drawn from it."}
        </p>
        <ActivityActions id={a.id} name={a.name} closed={closed} surplus={s.surplus} canDelete={!d.hasMoney} />
      </section>
    </>
  );
}

function Tile({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-2 rounded-(--radius-card) bg-card p-(--space-card) ring-1 ring-border">
      <p className="text-sm text-muted-foreground">{label}</p>
      {children}
      {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
    </div>
  );
}
