import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { getHandoverReport } from "@/lib/data/reports";
import type { HandoverReport } from "@/lib/services/reports";
import { formatCalendarDay, formatDateTimeEAT } from "@/lib/format";
import { PageHeader, PageSkeleton } from "@/components/dashboard/page-header";
import { PhaseBadge } from "@/components/activities/phase-badge";
import { Card, Check, Downloads, Row, Table, ksh, num, signedKsh } from "@/components/reports/parts";

export const metadata: Metadata = { title: "Handover report" };

export default function HandoverPage() {
  return (
    <Suspense fallback={<PageSkeleton label="Loading the report" rows={6} />}>
      <Loader />
    </Suspense>
  );
}

async function Loader() {
  return <HandoverView r={await getHandoverReport()} />;
}

function HandoverView({ r }: { r: HandoverReport }) {
  const p = r.position;
  return (
    <div className="flex flex-col gap-(--space-stack)">
      <PageHeader
        title="Handover report"
        description={`Everything a new treasurer needs to take over · as of ${formatCalendarDay(r.preparedOn)}`}
        back={{ href: "/reports", label: "Reports" }}
      >
        <Downloads href="/api/reports/handover" />
      </PageHeader>

      <div className="grid gap-(--space-grid) md:grid-cols-2 xl:grid-cols-3">
        <Card title="Where the money is">
          {r.accounts.map((a) => (
            <Row key={a.slug} label={a.detail ? `${a.name} (${a.detail})` : a.name} value={ksh(a.balance)} />
          ))}
          <Row label="Total" value={ksh(p.total)} strong />
        </Card>
        <Card title="Whose it is">
          <Row label="Kitty (the group's reserve)" value={ksh(p.kitty)} />
          <Row label="Held for open activities" value={ksh(p.held)} />
          <Row label="Not yet sorted" value={ksh(p.notSorted)} />
          <Row label="Total" value={ksh(p.total)} strong />
          <Check difference={r.difference} ok="Checked: the kitty history adds up to the kitty." wrong="The kitty history doesn't add up" />
        </Card>
        <Card title={`${r.year} at a glance`}>
          <Row label="Members on the books" value={r.people.members} />
          <Row label="Payers (members and guardians)" value={r.people.payers} />
          <Row label="Into the kitty" value={`+${ksh(r.kittyYear.in)}`} />
          <Row label="Out of the kitty" value={`−${ksh(r.kittyYear.out)}`} />
          {r.closedThisYear.map((c) => (
            <Row key={c.id} label={`${c.name} (closed ${formatCalendarDay(c.closedOn, { weekday: false })})`} value={`${signedKsh(c.result)} to kitty`} indent />
          ))}
        </Card>
      </div>

      <Card title="Open activities" aside={`${r.open.length} open`}>
        {r.open.length === 0 && <p className="text-sm text-muted-foreground">No open activities.</p>}
        <div className="flex flex-col gap-(--space-stack)">
          {r.open.map((a) => (
            <div key={a.id} className="flex flex-col gap-2 rounded-2xl bg-secondary/50 p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <Link href={`/reports/activities/${a.id}`} className="font-medium underline-offset-4 hover:underline">{a.name}</Link>
                <span className="flex items-center gap-2 text-xs text-muted-foreground">
                  deadline {formatCalendarDay(a.deadline, { weekday: false })} <PhaseBadge phase={a.phase} />
                </span>
              </div>
              <div className="grid grid-cols-2 gap-x-6 gap-y-1 sm:grid-cols-4">
                <Row label="Collected" value={ksh(a.collected)} />
                <Row label="Expected" value={ksh(a.expected)} />
                <Row label="Spent" value={ksh(a.spent)} />
                <Row label="Held" value={ksh(a.held)} />
              </div>
              {a.owing.length > 0 ? (
                <p className="text-sm">
                  <span className="text-muted-foreground">Still owe ({a.owing.length}): </span>
                  {a.owing.map((o) => `${o.name} ${ksh(o.balance)}`).join(" · ")}
                </p>
              ) : (
                <p className="text-sm text-muted-foreground">{a.expected ? "Nobody on the list owes anything." : "Nobody is on the list yet."}</p>
              )}
            </div>
          ))}
        </div>
      </Card>

      <div className="grid gap-(--space-grid) xl:grid-cols-2">
        <Card title="Payments not yet sorted" aside={`${r.unsorted.length} · ${ksh(p.notSorted)}`}>
          {r.unsorted.length === 0 ? (
            <p className="text-sm text-muted-foreground">Everything is sorted.</p>
          ) : (
            <Table head={["When", "From", "Receipt", { label: "Amount", num: true }]}>
              {r.unsorted.map((u) => (
                <tr key={u.id}>
                  <td className="whitespace-nowrap">{formatDateTimeEAT(u.occurredAt)}</td>
                  <td>{u.from}</td>
                  <td className="font-mono text-xs">{u.receipt ?? ""}</td>
                  <td className={num}>{ksh(u.amount)}</td>
                </tr>
              ))}
            </Table>
          )}
        </Card>
        <Card title="Cash not yet deposited" aside={`${r.cash.length} · ${ksh(r.cash.reduce((s, c) => s + c.amount, 0))}`}>
          {r.cash.length === 0 ? (
            <p className="text-sm text-muted-foreground">All cash received has been deposited.</p>
          ) : (
            <Table head={["When", "From", { label: "Amount", num: true }]}>
              {r.cash.map((c) => (
                <tr key={c.id}>
                  <td className="whitespace-nowrap">{formatDateTimeEAT(c.occurredAt)}</td>
                  <td>{c.from}</td>
                  <td className={num}>{ksh(c.amount)}</td>
                </tr>
              ))}
            </Table>
          )}
        </Card>
      </div>
    </div>
  );
}
