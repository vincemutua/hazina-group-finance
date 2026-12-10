import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { getActivityReport } from "@/lib/data/reports";
import type { ActivityReport } from "@/lib/services/reports";
import { formatCalendarDay, formatDateTimeEAT } from "@/lib/format";
import { cn } from "@/lib/utils";
import { PageHeader, PageSkeleton } from "@/components/dashboard/page-header";
import { PhaseBadge } from "@/components/activities/phase-badge";
import { Card, Check, Downloads, Row, Table, ksh, num, signedKsh } from "@/components/reports/parts";
import { STANDING } from "@/components/activities/standing";
import { UNLINKED_SPENDING, budgetItemDetails, costPurpose } from "@/lib/reports/words";

export const metadata: Metadata = { title: "Activity report" };

export default function ActivityReportPage({ params }: PageProps<"/reports/activities/[id]">) {
  return (
    <Suspense fallback={<PageSkeleton label="Loading the report" rows={6} />}>
      <Loader params={params} />
    </Suspense>
  );
}

async function Loader({ params }: { params: PageProps<"/reports/activities/[id]">["params"] }) {
  const r = await getActivityReport(Number((await params).id));
  if (!r) notFound();
  return <ActivityView r={r} />;
}

function ActivityView({ r }: { r: ActivityReport }) {
  const s = r.status;
  const a = s.activity;
  const closed = a.status === "closed";
  const counted = s.participants.filter((p) => p.standing !== "withdrawn");
  const count = (st: string) => counted.filter((p) => p.standing === st).length;
  return (
    <div className="flex flex-col gap-(--space-stack)">
      <PageHeader
        title={a.name}
        description={[
          a.kind === "registration" ? "Yearly registration" : formatCalendarDay(a.activityDate),
          a.venue,
          `${ksh(a.feePerMember)} per member`,
          `deadline ${formatCalendarDay(a.deadline, { weekday: false })}`,
          `prepared ${formatCalendarDay(r.preparedOn, { weekday: false })}`,
        ]
          .filter(Boolean)
          .join(" · ")}
        back={{ href: "/reports", label: "Reports" }}
      >
        <PhaseBadge phase={s.phase} />
        <Downloads href={`/api/reports/activities/${a.id}`} />
      </PageHeader>

      <div className="grid gap-(--space-grid) md:grid-cols-2 xl:grid-cols-3">
        <Card title="Collected">
          <Row label="From members" value={ksh(s.fromMembers)} />
          {s.otherIncome !== 0 && <Row label="Church support" value={ksh(s.otherIncome)} />}
          <Row label="Total collected" value={ksh(s.collected)} strong />
          <Row label={`Expected (${counted.length} × ${ksh(a.feePerMember)})`} value={ksh(s.expected)} muted />
          {s.expected > s.fromMembers && <Row label="Still owed by members" value={ksh(s.expected - s.fromMembers)} muted />}
        </Card>
        <Card title="Spent">
          {s.budget.length > 0 && <Row label="Budget" value={ksh(s.plannedTotal)} muted />}
          <Row label="Spent" value={ksh(s.spent)} />
          <Row label={closed ? "Moved to the kitty" : s.surplus >= 0 ? "Surplus so far" : "Shortfall so far"} value={signedKsh(r.result)} strong />
          <Check difference={r.difference} ok="Checked: the lists below add up to these totals." wrong="The lists don't add up to the totals" />
        </Card>
        <Card title="Members" aside={`${counted.length} expected`}>
          <Row label="Paid" value={count("paid")} />
          <Row label="Paid late" value={count("late")} />
          <Row label="Partly paid" value={count("partial")} />
          <Row label="Not paid" value={count("not_paid")} />
          {s.participants.length > counted.length && <Row label="Withdrawn" value={s.participants.length - counted.length} muted />}
        </Card>
      </div>

      {s.budget.length > 0 && (
        <Card title="Budget vs actual">
          <Table head={["Item", "Details", { label: "Budget", num: true }, { label: "Spent", num: true }, { label: "Difference", num: true }]}>
            {s.budget.map((b) => (
              <tr key={b.id}>
                <td className="font-medium">{b.name}</td>
                <td className="text-muted-foreground">{budgetItemDetails(b) || "Fixed total"}</td>
                <td className={num}>{ksh(b.planned)}</td>
                <td className={num}>{ksh(b.spent)}</td>
                <td className={cn(num, b.spent > b.planned && "text-destructive")}>{signedKsh(b.planned - b.spent)}</td>
              </tr>
            ))}
            {s.unbudgetedSpent > 0 && (
              <tr>
                <td className="font-medium">{UNLINKED_SPENDING}</td>
                <td className="text-muted-foreground">Sent to the organising secretary, M-PESA charges</td>
                <td className={num}>—</td>
                <td className={num}>{ksh(s.unbudgetedSpent)}</td>
                <td className={num}>—</td>
              </tr>
            )}
            <tr className="font-medium">
              <td>Total</td>
              <td />
              <td className={num}>{ksh(s.plannedTotal)}</td>
              <td className={num}>{ksh(s.spent)}</td>
              <td className={cn(num, s.spent > s.plannedTotal && "text-destructive")}>{signedKsh(s.plannedTotal - s.spent)}</td>
            </tr>
          </Table>
        </Card>
      )}

      <Card title="Who paid" aside={`${s.participants.length} on the list`}>
        {s.participants.length === 0 ? (
          <p className="text-sm text-muted-foreground">Nobody is on the list yet.</p>
        ) : (
          <Table head={["Member", "Status", { label: "Paid", num: true }, { label: "Balance", num: true }, "Last paid"]}>
            {s.participants.map((p) => (
              <tr key={p.memberId} className={cn(p.standing === "withdrawn" && "text-muted-foreground")}>
                <td className="font-medium">{p.name}</td>
                <td><span className={cn("rounded-full px-2 py-0.5 text-[11px] font-medium", STANDING[p.standing].className)}>{STANDING[p.standing].label}</span></td>
                <td className={num}>{ksh(p.paid)}</td>
                <td className={num}>{p.standing === "withdrawn" ? "—" : ksh(Math.max(0, p.balance))}</td>
                <td className="whitespace-nowrap text-muted-foreground">{p.lastPaidAt ? formatDateTimeEAT(p.lastPaidAt) : "—"}</td>
              </tr>
            ))}
          </Table>
        )}
      </Card>

      <div className="grid gap-(--space-grid) xl:grid-cols-2">
        <Card title="Payments" aside={`${r.payments.length} · ${ksh(s.collected)}`}>
          {r.payments.length === 0 ? (
            <p className="text-sm text-muted-foreground">No payments yet.</p>
          ) : (
            <Table head={["When", "From", "For", { label: "Amount", num: true }]}>
              {r.payments.map((p, i) => (
                <tr key={`${p.transactionId}-${i}`}>
                  <td className="whitespace-nowrap">{formatDateTimeEAT(p.occurredAt)}</td>
                  <td className="max-w-44 truncate">{p.who}</td>
                  <td>
                    {p.member ?? p.category}
                    {p.isLate && <span className="ml-1.5 rounded-full bg-destructive/15 px-1.5 py-0.5 text-[11px] text-destructive">Late</span>}
                  </td>
                  <td className={num}>{ksh(p.amount)}</td>
                </tr>
              ))}
            </Table>
          )}
        </Card>
        <Card title="Costs" aside={`${r.costs.length} · ${ksh(s.spent)}`}>
          {r.costs.length === 0 ? (
            <p className="text-sm text-muted-foreground">Nothing spent yet.</p>
          ) : (
            <Table head={["When", "Paid to", "For", { label: "Amount", num: true }]}>
              {r.costs.map((c, i) => (
                <tr key={`${c.transactionId}-${i}`}>
                  <td className="whitespace-nowrap">{formatDateTimeEAT(c.occurredAt)}</td>
                  <td className="max-w-44 truncate">{c.who}</td>
                  <td>{costPurpose(c)}</td>
                  <td className={num}>{ksh(c.amount)}</td>
                </tr>
              ))}
            </Table>
          )}
        </Card>
      </div>
      <p className="text-xs text-muted-foreground">
        <Link href={`/activities/${a.id}`} className="underline-offset-4 hover:underline">Open the activity</Link> to add participants or record money.
      </p>
    </div>
  );
}
