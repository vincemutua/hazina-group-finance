import "server-only";
import { Document, Font, Page, StyleSheet, Text, View, renderToBuffer } from "@react-pdf/renderer";
import { formatCalendarDay, formatDateTimeEAT, formatKsh, formatMonth } from "@/lib/format";
import type { ActivityReport, HandoverReport, MonthlyReport } from "@/lib/services/reports";
import { PHASE_LABEL, STANDING_LABEL, UNLINKED_SPENDING, balanceWords, budgetItemDetails, costPurpose } from "./words";

// PDF versions of the reports (requirements §11 phase 5), A4, built from the same report data
// as the screens. The standard PDF fonts only cover Western European characters, so money
// uses a plain hyphen for minus and nothing here uses arrows or other symbols.

// Never split names or receipt numbers across lines with a hyphen.
Font.registerHyphenationCallback((word) => [word]);

const ksh = (cents: number) => formatKsh(cents, { decimals: false }).replace("−", "-");
const signed = (cents: number) => (cents > 0 ? "+" : "") + ksh(cents);
const day = (iso: string) => formatCalendarDay(iso, { weekday: false });

const ink = "#111111";
const muted = "#666666";
const rule = "#dddddd";
const accent = "#1d4ed8";

const s = StyleSheet.create({
  page: { paddingTop: 36, paddingBottom: 48, paddingHorizontal: 36, fontFamily: "Helvetica", fontSize: 9, color: ink },
  brand: { fontFamily: "Helvetica-Bold", fontSize: 10, color: accent, letterSpacing: 1 },
  title: { fontFamily: "Helvetica-Bold", fontSize: 18, marginTop: 4 },
  subtitle: { color: muted, marginTop: 2 },
  header: { borderBottomWidth: 1, borderBottomColor: ink, paddingBottom: 8, marginBottom: 12 },
  grid: { flexDirection: "row", flexWrap: "wrap", marginHorizontal: -6 },
  cell: { width: "50%", paddingHorizontal: 6, marginBottom: 12 },
  full: { width: "100%", paddingHorizontal: 6, marginBottom: 12 },
  h2: { fontFamily: "Helvetica-Bold", fontSize: 10, marginBottom: 4, paddingBottom: 2, borderBottomWidth: 0.5, borderBottomColor: rule },
  row: { flexDirection: "row", justifyContent: "space-between", paddingVertical: 1.5 },
  total: { flexDirection: "row", justifyContent: "space-between", paddingTop: 3, marginTop: 2, borderTopWidth: 0.5, borderTopColor: ink, fontFamily: "Helvetica-Bold" },
  indent: { paddingLeft: 8, color: muted },
  muted: { color: muted },
  note: { color: muted, fontSize: 8, marginTop: 3 },
  warn: { color: "#b91c1c", fontSize: 8, marginTop: 3 },
  th: { flexDirection: "row", borderBottomWidth: 0.75, borderBottomColor: ink, paddingVertical: 3, fontFamily: "Helvetica-Bold", fontSize: 8 },
  tr: { flexDirection: "row", borderBottomWidth: 0.5, borderBottomColor: rule, paddingVertical: 2.5 },
  td: { paddingRight: 4 },
  footer: { position: "absolute", bottom: 20, left: 36, right: 36, flexDirection: "row", justifyContent: "space-between", color: muted, fontSize: 7.5 },
});

function Shell({ title, subtitle, children }: { title: string; subtitle: string; children: React.ReactNode }) {
  return (
    <Document title={`Hazina - ${title}`} author="Hazina" creator="Hazina">
      <Page size="A4" style={s.page} wrap>
        <View style={s.header}>
          <Text style={s.brand}>HAZINA</Text>
          <Text style={s.title}>{title}</Text>
          <Text style={s.subtitle}>{subtitle}</Text>
        </View>
        {children}
        <View style={s.footer} fixed>
          <Text>Hazina · {title}</Text>
          <Text render={({ pageNumber, totalPages }) => `Page ${pageNumber} of ${totalPages}`} />
        </View>
      </Page>
    </Document>
  );
}

function Box({ title, wide, children }: { title: string; wide?: boolean; children: React.ReactNode }) {
  return (
    <View style={wide ? s.full : s.cell} wrap={false}>
      <Text style={s.h2}>{title}</Text>
      {children}
    </View>
  );
}

function Line({ label, value, total, indent, muted }: { label: string; value: string | number; total?: boolean; indent?: boolean; muted?: boolean }) {
  return (
    <View style={total ? s.total : s.row}>
      <Text style={[indent ? s.indent : {}, muted ? s.muted : {}, { flex: 1, paddingRight: 6 }]}>{label}</Text>
      <Text style={muted ? s.muted : {}}>{String(value)}</Text>
    </View>
  );
}

type Col = { label: string; width: number; right?: boolean };

/** A table whose header repeats on every page. Widths are fractions of the line (sum to 1). */
function Grid({ cols, rows }: { cols: Col[]; rows: (string | number)[][] }) {
  const cellStyle = (c: Col) => [s.td, { width: `${c.width * 100}%`, textAlign: c.right ? ("right" as const) : ("left" as const) }];
  return (
    <View>
      <View style={s.th} fixed>
        {cols.map((c) => (
          <Text key={c.label} style={cellStyle(c)}>
            {c.label}
          </Text>
        ))}
      </View>
      {rows.map((r, i) => (
        <View key={i} style={s.tr} wrap={false}>
          {cols.map((c, j) => (
            <Text key={c.label} style={cellStyle(c)}>
              {String(r[j] ?? "")}
            </Text>
          ))}
        </View>
      ))}
    </View>
  );
}

function Totals({ rows, total, empty }: { rows: { label: string; amount: number }[]; total: number; empty: string }) {
  if (!rows.length) return <Text style={s.muted}>{empty}</Text>;
  return (
    <>
      {rows.map((r) => (
        <Line key={r.label} label={r.label} value={ksh(r.amount)} />
      ))}
      <Line label="Total" value={ksh(total)} total />
    </>
  );
}

const check = (difference: number, ok: string, wrong: string) =>
  difference === 0 ? <Text style={s.note}>{ok}</Text> : <Text style={s.warn}>{`${wrong} (${ksh(Math.abs(difference))}).`}</Text>;

export function MonthlyPdf({ r }: { r: MonthlyReport }) {
  const title = `Monthly report: ${formatMonth(r.month)}${r.current ? " (so far)" : ""}`;
  const owing = r.activities.filter((a) => a.phase === "past_deadline" && a.owing > 0);
  return (
    <Shell title={title} subtitle={`${day(r.first)} to ${day(r.lastDay)} · prepared ${day(r.preparedOn)}`}>
      <View style={s.grid}>
        <Box title="Group money">
          <Line label={`At the start (${day(r.first)})`} value={ksh(r.opening.total)} />
          <Line label="Money in" value={`+${ksh(r.totalIn)}`} />
          <Line label="Money out" value={`-${ksh(r.totalOut)}`} />
          {r.transfersIn !== r.transfersOut && <Line label="Other movements" value={signed(r.transfersIn - r.transfersOut)} />}
          <Line label={r.current ? "Now" : `At the end (${day(r.lastDay)})`} value={ksh(r.closing.total)} total />
          {check(r.difference, "Checked: start + in - out = end.", "The month doesn't balance")}
        </Box>
        <Box title="Balance check">
          {(() => {
            const w = balanceWords(r.balance.wallet, "wallet");
            const c = r.balance.cash ? balanceWords(r.balance.cash, "cash") : null;
            const problem = r.balance.wallet?.status === "difference" ? r.balance.wallet : r.balance.cash?.status === "difference" ? r.balance.cash : null;
            return (
              <>
                <Line label={w.label} value={w.value} />
                {c && <Line label={c.label} value={c.value} />}
                {!r.balance.wallet ? (
                  <Text style={s.note}>The real M-PESA balance wasn&apos;t checked this month.</Text>
                ) : problem ? (
                  <Text style={s.warn}>{problem.message}</Text>
                ) : (
                  <Text style={s.note}>Balanced: the real balance matches Hazina.</Text>
                )}
              </>
            );
          })()}
        </Box>
        <Box title={r.current ? "Where it is now" : "Where it was at the end"}>
          <Line label="Group wallet" value={ksh(r.closing.wallet)} />
          <Line label="Cash on hand" value={ksh(r.closing.cashOnHand)} />
          <Line label="Total" value={ksh(r.closing.total)} total />
          <Line label="Kitty" value={ksh(r.closing.kitty)} muted />
          <Line label="Held for open activities" value={ksh(r.closing.held)} muted />
          {r.closing.notSorted > 0 && <Line label="Not yet sorted" value={ksh(r.closing.notSorted)} muted />}
        </Box>
        <Box title="Money in, by purpose">
          <Totals rows={r.moneyIn} total={r.totalIn} empty="No money came in this month." />
        </Box>
        <Box title="Money out, by purpose">
          <Totals rows={r.moneyOut} total={r.totalOut} empty="Nothing was spent this month." />
        </Box>
        <Box title="Kitty">
          <Line label="At the start" value={ksh(r.kitty.opening)} />
          {r.kitty.moves.map((e) => (
            <Line key={e.key} label={e.label} value={`${e.direction === "in" ? "+" : "-"}${ksh(e.amount)}`} indent />
          ))}
          {r.kitty.advancesChange !== 0 && <Line label="Advances to open activities" value={signed(r.kitty.advancesChange)} indent />}
          {r.kitty.unsortedOutChange !== 0 && <Line label="Spending not yet sorted" value={signed(r.kitty.unsortedOutChange)} indent />}
          <Line label={r.current ? "Now" : "At the end"} value={ksh(r.kitty.closing)} total />
        </Box>
        <Box title="Needs attention">
          {r.attention.unsortedCount === 0 && r.attention.cashCount === 0 && owing.length === 0 && <Text style={s.muted}>Nothing outstanding.</Text>}
          {r.attention.unsortedCount > 0 && <Line label={`Payments not yet sorted (${r.attention.unsortedCount})`} value={ksh(r.attention.unsortedAmount)} />}
          {r.attention.cashCount > 0 && <Line label={`Cash not yet deposited (${r.attention.cashCount})`} value={ksh(r.attention.cashAmount)} />}
          {owing.map((a) => (
            <Line key={a.id} label={`${a.name}: deadline passed`} value={`${a.owing} still owe`} />
          ))}
        </Box>
        <Box title="Activities" wide>
          {r.activities.length === 0 ? (
            <Text style={s.muted}>No activity was open this month.</Text>
          ) : (
            <Grid
              cols={[
                { label: "Activity", width: 0.24 },
                { label: "Status", width: 0.12 },
                { label: "Collected", width: 0.11, right: true },
                { label: "Expected", width: 0.11, right: true },
                { label: "Paid", width: 0.08, right: true },
                { label: "Spent", width: 0.1, right: true },
                { label: "This month", width: 0.12, right: true },
                { label: "Result", width: 0.12, right: true },
              ]}
              rows={r.activities.map((a) => [
                a.name,
                PHASE_LABEL[a.phase],
                ksh(a.collected),
                a.expected ? ksh(a.expected) : "-",
                a.participants ? `${a.paid}/${a.participants}` : "-",
                ksh(a.spent),
                `+${ksh(a.collectedThisMonth)}`,
                a.closedThisMonth ? `${signed(a.resultToKitty ?? 0)} to kitty` : "open",
              ])}
            />
          )}
        </Box>
      </View>

      <View break>
        <Text style={s.h2}>{`Every transaction (${r.lines.length})`}</Text>
        {r.lines.length === 0 ? (
          <Text style={s.muted}>No transactions this month.</Text>
        ) : (
          <Grid
            cols={[
              { label: "When", width: 0.13 },
              { label: "Who", width: 0.22 },
              { label: "What for", width: 0.35 },
              { label: "Receipt", width: 0.12 },
              { label: "In", width: 0.09, right: true },
              { label: "Out", width: 0.09, right: true },
            ]}
            rows={r.lines.map((l) => [
              formatDateTimeEAT(l.at),
              l.who,
              `${l.purpose}${l.late ? " (late)" : ""}${l.account === "cash" ? " (cash)" : ""}${l.kind === "transfer" ? " [transfer]" : ""}`,
              l.receipt ?? "",
              l.direction === "in" ? ksh(l.amount) : "",
              l.direction === "out" ? ksh(l.amount) : "",
            ])}
          />
        )}
        {r.transfersIn + r.transfersOut > 0 && (
          <Text style={s.note}>Rows marked [transfer] move money between the group&apos;s own accounts (cash deposited to the wallet). They aren&apos;t income or spending.</Text>
        )}
      </View>
    </Shell>
  );
}

export function ActivityPdf({ r }: { r: ActivityReport }) {
  const st = r.status;
  const a = st.activity;
  const counted = st.participants.filter((p) => p.standing !== "withdrawn");
  const count = (x: string) => counted.filter((p) => p.standing === x).length;
  const subtitle = [
    a.kind === "registration" ? "Yearly registration" : formatCalendarDay(a.activityDate),
    a.venue,
    `${ksh(a.feePerMember)} per member`,
    `deadline ${day(a.deadline)}`,
    PHASE_LABEL[st.phase],
    `prepared ${day(r.preparedOn)}`,
  ]
    .filter(Boolean)
    .join(" · ");
  return (
    <Shell title={a.name} subtitle={subtitle}>
      <View style={s.grid}>
        <Box title="Collected">
          <Line label="From members" value={ksh(st.fromMembers)} />
          {st.otherIncome !== 0 && <Line label="Church support" value={ksh(st.otherIncome)} />}
          <Line label="Total collected" value={ksh(st.collected)} total />
          <Line label={`Expected (${counted.length} x ${ksh(a.feePerMember)})`} value={ksh(st.expected)} muted />
          {st.expected > st.fromMembers && <Line label="Still owed by members" value={ksh(st.expected - st.fromMembers)} muted />}
        </Box>
        <Box title="Spent">
          {st.budget.length > 0 && <Line label="Budget" value={ksh(st.plannedTotal)} muted />}
          <Line label="Spent" value={ksh(st.spent)} />
          <Line label={a.status === "closed" ? "Moved to the kitty" : st.surplus >= 0 ? "Surplus so far" : "Shortfall so far"} value={signed(r.result)} total />
          {check(r.difference, "Checked: the lists below add up to these totals.", "The lists don't add up to the totals")}
        </Box>
        <Box title="Members" wide>
          <Text>
            {`${counted.length} expected: ${count("paid")} paid, ${count("late")} paid late, ${count("partial")} partly paid, ${count("not_paid")} not paid` +
              (st.participants.length > counted.length ? `, ${st.participants.length - counted.length} withdrawn.` : ".")}
          </Text>
        </Box>
        {st.budget.length > 0 && (
          <Box title="Budget vs actual" wide>
            <Grid
              cols={[
                { label: "Item", width: 0.22 },
                { label: "Details", width: 0.30 },
                { label: "Budget", width: 0.16, right: true },
                { label: "Spent", width: 0.16, right: true },
                { label: "Difference", width: 0.16, right: true },
              ]}
              rows={[
                ...st.budget.map((b) => [b.name, budgetItemDetails(b).replace("−", "-") || "Fixed total", ksh(b.planned), ksh(b.spent), signed(b.planned - b.spent)]),
                ...(st.unbudgetedSpent > 0 ? [[UNLINKED_SPENDING, "Organising secretary, charges", "-", ksh(st.unbudgetedSpent), "-"]] : []),
                ["Total", "", ksh(st.plannedTotal), ksh(st.spent), signed(st.plannedTotal - st.spent)],
              ]}
            />
          </Box>
        )}
      </View>
      <View style={{ marginBottom: 12 }}>
        <Text style={s.h2}>{`Who paid (${st.participants.length})`}</Text>
        {st.participants.length === 0 ? (
          <Text style={s.muted}>Nobody is on the list yet.</Text>
        ) : (
          <Grid
            cols={[
              { label: "Member", width: 0.36 },
              { label: "Status", width: 0.16 },
              { label: "Paid", width: 0.14, right: true },
              { label: "Balance", width: 0.14, right: true },
              { label: "Last paid", width: 0.2 },
            ]}
            rows={st.participants.map((p) => [
              p.name,
              STANDING_LABEL[p.standing],
              ksh(p.paid),
              p.standing === "withdrawn" ? "-" : ksh(Math.max(0, p.balance)),
              p.lastPaidAt ? formatDateTimeEAT(p.lastPaidAt) : "-",
            ])}
          />
        )}
      </View>
      <View style={{ marginBottom: 12 }}>
        <Text style={s.h2}>{`Payments (${r.payments.length})`}</Text>
        {r.payments.length === 0 ? (
          <Text style={s.muted}>No payments yet.</Text>
        ) : (
          <Grid
            cols={[
              { label: "When", width: 0.18 },
              { label: "From", width: 0.3 },
              { label: "For", width: 0.3 },
              { label: "Receipt", width: 0.12 },
              { label: "Amount", width: 0.1, right: true },
            ]}
            rows={r.payments.map((p) => [formatDateTimeEAT(p.occurredAt), p.who ?? "", `${p.member ?? p.category}${p.isLate ? " (late)" : ""}`, p.receipt ?? "", ksh(p.amount)])}
          />
        )}
      </View>
      <View>
        <Text style={s.h2}>{`Costs (${r.costs.length})`}</Text>
        {r.costs.length === 0 ? (
          <Text style={s.muted}>Nothing spent yet.</Text>
        ) : (
          <Grid
            cols={[
              { label: "When", width: 0.18 },
              { label: "Paid to", width: 0.3 },
              { label: "For", width: 0.3 },
              { label: "Receipt", width: 0.12 },
              { label: "Amount", width: 0.1, right: true },
            ]}
            rows={r.costs.map((c) => [formatDateTimeEAT(c.occurredAt), c.who ?? "", costPurpose(c), c.receipt ?? "", ksh(c.amount)])}
          />
        )}
      </View>
    </Shell>
  );
}

export function HandoverPdf({ r }: { r: HandoverReport }) {
  const p = r.position;
  return (
    <Shell title="Handover report" subtitle={`Everything a new treasurer needs to take over · as of ${formatCalendarDay(r.preparedOn)}`}>
      <View style={s.grid}>
        <Box title="Where the money is">
          {r.accounts.map((a) => (
            <Line key={a.slug} label={a.detail ? `${a.name} (${a.detail})` : a.name} value={ksh(a.balance)} />
          ))}
          <Line label="Total" value={ksh(p.total)} total />
        </Box>
        <Box title="Whose it is">
          <Line label="Kitty (the group's reserve)" value={ksh(p.kitty)} />
          <Line label="Held for open activities" value={ksh(p.held)} />
          <Line label="Not yet sorted" value={ksh(p.notSorted)} />
          <Line label="Total" value={ksh(p.total)} total />
          {check(r.difference, "Checked: the kitty history adds up to the kitty.", "The kitty history doesn't add up")}
        </Box>
        <Box title={`${r.year} at a glance`} wide>
          <Line label="Members on the books" value={r.people.members} />
          <Line label="Payers (members and guardians)" value={r.people.payers} />
          <Line label="Into the kitty" value={`+${ksh(r.kittyYear.in)}`} />
          <Line label="Out of the kitty" value={`-${ksh(r.kittyYear.out)}`} />
          {r.closedThisYear.map((c) => (
            <Line key={c.id} label={`${c.name} (closed ${day(c.closedOn)})`} value={`${signed(c.result)} to kitty`} indent />
          ))}
        </Box>
      </View>
      <Text style={s.h2}>{`Open activities (${r.open.length})`}</Text>
      {r.open.length === 0 && <Text style={s.muted}>No open activities.</Text>}
      {r.open.map((a) => (
        <View key={a.id} style={{ marginBottom: 10 }} wrap={false}>
          <Text style={{ fontFamily: "Helvetica-Bold" }}>{`${a.name} · ${PHASE_LABEL[a.phase]} · deadline ${day(a.deadline)}`}</Text>
          <Text>{`Collected ${ksh(a.collected)}${a.expected ? ` of ${ksh(a.expected)} expected` : ""} · spent ${ksh(a.spent)} · held ${ksh(a.held)}`}</Text>
          <Text style={s.muted}>
            {a.owing.length ? `Still owe (${a.owing.length}): ${a.owing.map((o) => `${o.name} ${ksh(o.balance)}`).join(", ")}` : a.expected ? "Nobody on the list owes anything." : "Nobody is on the list yet."}
          </Text>
        </View>
      ))}
      <View style={{ marginTop: 6, marginBottom: 12 }}>
        <Text style={s.h2}>{`Payments not yet sorted (${r.unsorted.length})`}</Text>
        {r.unsorted.length === 0 ? (
          <Text style={s.muted}>Everything is sorted.</Text>
        ) : (
          <Grid
            cols={[
              { label: "When", width: 0.22 },
              { label: "From", width: 0.42 },
              { label: "Receipt", width: 0.18 },
              { label: "Amount", width: 0.18, right: true },
            ]}
            rows={r.unsorted.map((u) => [formatDateTimeEAT(u.occurredAt), u.from ?? "", u.receipt ?? "", ksh(u.amount)])}
          />
        )}
      </View>
      <View>
        <Text style={s.h2}>{`Cash not yet deposited (${r.cash.length})`}</Text>
        {r.cash.length === 0 ? (
          <Text style={s.muted}>All cash received has been deposited.</Text>
        ) : (
          <Grid
            cols={[
              { label: "When", width: 0.3 },
              { label: "From", width: 0.5 },
              { label: "Amount", width: 0.2, right: true },
            ]}
            rows={r.cash.map((c) => [formatDateTimeEAT(c.occurredAt), c.from ?? "Cash", ksh(c.amount)])}
          />
        )}
      </View>
    </Shell>
  );
}

export function renderPdf(doc: React.ReactElement<React.ComponentProps<typeof Document>>) {
  return renderToBuffer(doc);
}
