import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { getMonthlyReport } from "@/lib/data/reports";
import type { MonthlyReport } from "@/lib/services/reports";
import { formatCalendarDay, formatDateTimeEAT, formatMonth } from "@/lib/format";
import { cn } from "@/lib/utils";
import { PageHeader, PageSkeleton } from "@/components/dashboard/page-header";
import { PhaseBadge } from "@/components/activities/phase-badge";
import { Card, Check, Downloads, Row, Table, Totals, ksh, num, signedKsh } from "@/components/reports/parts";
import { balanceWords } from "@/lib/reports/words";
import { AlertTriangle, CheckCircle2 } from "lucide-react";

export const metadata: Metadata = { title: "Monthly report" };

export default function MonthlyReportPage({ params }: PageProps<"/reports/monthly/[month]">) {
  return (
    <Suspense fallback={<PageSkeleton label="Loading the report" rows={6} />}>
      <Loader params={params} />
    </Suspense>
  );
}

async function Loader({ params }: { params: PageProps<"/reports/monthly/[month]">["params"] }) {
  const { month } = await params;
  const r = await getMonthlyReport(month);
  if (!r) notFound();
  return <MonthlyView r={r} />;
}

/** §10.1c: the real balance typed in this month, against Hazina's own figure. */
function BalanceCard({ r }: { r: MonthlyReport }) {
  const wallet = balanceWords(r.balance.wallet, "wallet");
  const cash = balanceWords(r.balance.cash, "cash");
  const checked = r.balance.wallet != null;
  return (
    <Card title="Balance check" aside={<Link href="/reports/balance" className="text-primary underline-offset-4 hover:underline">{checked ? "Checks" : "Check now"}</Link>}>
      <Row label={wallet.label} value={wallet.value} />
      {r.balance.cash && <Row label={cash.label} value={cash.value} />}
      {!checked ? (
        <p className="text-xs text-muted-foreground">Type the real M-PESA balance at month end to confirm nothing is missing.</p>
      ) : r.balance.balanced ? (
        <p className="flex items-center gap-1.5 text-xs text-muted-foreground"><CheckCircle2 className="size-3.5 text-success" aria-hidden /> Balanced: the real balance matches Hazina.</p>
      ) : (
        <p role="alert" className="flex items-start gap-1.5 text-xs text-destructive">
          <AlertTriangle className="mt-0.5 size-3.5 shrink-0" aria-hidden /> {(r.balance.wallet?.status === "difference" ? r.balance.wallet : r.balance.cash)?.message}
        </p>
      )}
    </Card>
  );
}

function MonthlyView({ r }: { r: MonthlyReport }) {
  const owingPastDeadline = r.activities.filter((a) => a.phase === "past_deadline" && a.owing > 0);
  const attention = r.attention.unsortedCount > 0 || r.attention.cashCount > 0 || owingPastDeadline.length > 0;
  return (
    <div className="flex flex-col gap-(--space-stack)">
      <PageHeader
        title={`${formatMonth(r.month)}${r.current ? " so far" : ""}`}
        description={`Monthly report · ${formatCalendarDay(r.first, { weekday: false })} to ${formatCalendarDay(r.lastDay, { weekday: false })} · prepared ${formatCalendarDay(r.preparedOn, { weekday: false })}`}
        back={{ href: "/reports", label: "Reports" }}
      >
        <Downloads href={`/api/reports/monthly/${r.month}`} />
      </PageHeader>

      <div className="grid gap-(--space-grid) md:grid-cols-2 xl:grid-cols-3">
        <Card title="Group money">
          <Row label={`At the start (${formatCalendarDay(r.first, { weekday: false })})`} value={ksh(r.opening.total)} />
          <Row label="Money in" value={`+${ksh(r.totalIn)}`} />
          <Row label="Money out" value={`−${ksh(r.totalOut)}`} />
          {r.transfersIn !== r.transfersOut && <Row label="Other movements" value={signedKsh(r.transfersIn - r.transfersOut)} />}
          <Row label={r.current ? "Now" : `At the end (${formatCalendarDay(r.lastDay, { weekday: false })})`} value={ksh(r.closing.total)} strong />
          <Check difference={r.difference} ok="Checked: start + in − out = end." wrong="The month doesn't balance" />
        </Card>

        <BalanceCard r={r} />

        <Card title={r.current ? "Where it is now" : "Where it was at the end"}>
          <Row label="Group wallet" value={ksh(r.closing.wallet)} />
          <Row label="Cash on hand" value={ksh(r.closing.cashOnHand)} />
          <Row label="Total" value={ksh(r.closing.total)} strong />
          <Row label="Kitty" value={ksh(r.closing.kitty)} muted />
          <Row label="Held for open activities" value={ksh(r.closing.held)} muted />
          {r.closing.notSorted > 0 && <Row label="Not yet sorted" value={ksh(r.closing.notSorted)} muted />}
        </Card>

        <Card title="Kitty" aside={`${ksh(r.kitty.opening)} → ${ksh(r.kitty.closing)}`}>
          <Row label="At the start" value={ksh(r.kitty.opening)} />
          {r.kitty.moves.map((e) => (
            <Row key={e.key} label={e.label} value={`${e.direction === "in" ? "+" : "−"}${ksh(e.amount)}`} indent />
          ))}
          {r.kitty.advancesChange !== 0 && <Row label="Advances to open activities" value={signedKsh(r.kitty.advancesChange)} indent />}
          {r.kitty.unsortedOutChange !== 0 && <Row label="Spending not yet sorted" value={signedKsh(r.kitty.unsortedOutChange)} indent />}
          {r.kitty.moves.length === 0 && r.kitty.advancesChange === 0 && r.kitty.unsortedOutChange === 0 && <p className="text-xs text-muted-foreground">No kitty movements this month.</p>}
          <Row label={r.current ? "Now" : "At the end"} value={ksh(r.kitty.closing)} strong />
        </Card>

        <Card title="Money in" aside="by purpose">
          <Totals rows={r.moneyIn} total={r.totalIn} empty="No money came in this month." />
        </Card>
        <Card title="Money out" aside="by purpose">
          <Totals rows={r.moneyOut} total={r.totalOut} empty="Nothing was spent this month." />
        </Card>
        <Card title="Needs attention">
          {!attention && <p className="text-sm text-muted-foreground">Nothing outstanding.</p>}
          {r.attention.unsortedCount > 0 && (
            <Row label={<Link href="/transactions" className="underline-offset-4 hover:underline">{r.attention.unsortedCount} payment{r.attention.unsortedCount === 1 ? "" : "s"} not yet sorted</Link>} value={ksh(r.attention.unsortedAmount)} />
          )}
          {r.attention.cashCount > 0 && (
            <Row label={<Link href="/transactions/deposit" className="underline-offset-4 hover:underline">Cash not yet deposited ({r.attention.cashCount})</Link>} value={ksh(r.attention.cashAmount)} />
          )}
          {owingPastDeadline.map((a) => (
            <Row key={a.id} label={<Link href={`/activities/${a.id}`} className="underline-offset-4 hover:underline">{a.name}: deadline passed</Link>} value={`${a.owing} still owe`} />
          ))}
        </Card>
      </div>

      <Card title="Activities">
        {r.activities.length === 0 ? (
          <p className="text-sm text-muted-foreground">No activity was open this month.</p>
        ) : (
          <Table head={["Activity", "Status", { label: "Collected", num: true }, { label: "Expected", num: true }, "Paid", { label: "Spent", num: true }, { label: "This month in / out", num: true }, { label: "Result", num: true }]}>
            {r.activities.map((a) => (
              <tr key={a.id}>
                <td className="font-medium">
                  <Link href={`/reports/activities/${a.id}`} className="underline-offset-4 hover:underline">{a.name}</Link>
                </td>
                <td><PhaseBadge phase={a.phase} /></td>
                <td className={num}>{ksh(a.collected)}</td>
                <td className={num}>{a.expected ? ksh(a.expected) : "—"}</td>
                <td className="whitespace-nowrap tabular">{a.participants ? `${a.paid} of ${a.participants}` : "—"}</td>
                <td className={num}>{ksh(a.spent)}</td>
                <td className={num}>+{ksh(a.collectedThisMonth)} / −{ksh(a.spentThisMonth)}</td>
                <td className={cn(num, a.closedThisMonth && ((a.resultToKitty ?? 0) >= 0 ? "text-success" : "text-destructive"))}>
                  {a.closedThisMonth ? `${signedKsh(a.resultToKitty ?? 0)} to kitty` : "open"}
                </td>
              </tr>
            ))}
          </Table>
        )}
      </Card>

      <Card title="Every transaction" aside={`${r.lines.length} this month`}>
        {r.lines.length === 0 ? (
          <p className="text-sm text-muted-foreground">No transactions this month.</p>
        ) : (
          <Table head={["When", "Who", "What for", "Receipt", { label: "In", num: true }, { label: "Out", num: true }]}>
            {r.lines.map((l) => (
              <tr key={l.id} className={cn(l.kind === "transfer" && "text-muted-foreground")}>
                <td className="whitespace-nowrap">{formatDateTimeEAT(l.at)}</td>
                <td className="max-w-48 truncate">{l.who}</td>
                <td className="min-w-48">
                  {l.purpose}
                  {l.late && <span className="ml-1.5 rounded-full bg-destructive/15 px-1.5 py-0.5 text-[11px] text-destructive">Late</span>}
                  {l.unsorted && <span className="ml-1.5 rounded-full bg-primary/15 px-1.5 py-0.5 text-[11px] text-primary">To sort</span>}
                  {l.account === "cash" && <span className="ml-1.5 text-xs text-muted-foreground">(cash)</span>}
                </td>
                <td className="whitespace-nowrap font-mono text-xs">{l.receipt ?? ""}</td>
                <td className={num}>{l.direction === "in" ? ksh(l.amount) : ""}</td>
                <td className={num}>{l.direction === "out" ? ksh(l.amount) : ""}</td>
              </tr>
            ))}
          </Table>
        )}
        {r.transfersIn + r.transfersOut > 0 && (
          <p className="text-xs text-muted-foreground">Greyed rows move money between the group&apos;s own accounts (cash deposited to the wallet). They aren&apos;t income or spending.</p>
        )}
      </Card>
    </div>
  );
}
