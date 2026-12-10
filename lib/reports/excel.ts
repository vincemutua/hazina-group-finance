import "server-only";
import ExcelJS from "exceljs";
import { formatMonth } from "@/lib/format";
import type { ActivityReport, HandoverReport, MonthlyReport } from "@/lib/services/reports";
import { PHASE_LABEL, STANDING_LABEL, UNLINKED_SPENDING, costPurpose, balanceWords } from "./words";

// Excel versions of the reports: one sheet per part, money as real numbers in shillings
// (formatted #,##0.00) so the treasurer can sum, filter and sort. Dates are real dates in
// East Africa Time.

const MONEY = "#,##0.00";
const kshNum = (cents: number) => cents / 100;
/** Excel has no time zones: write the EAT wall-clock time. */
const eat = (at: Date | string) => new Date(new Date(at).getTime() + 3 * 3600_000);

type Col = { header: string; key: string; width: number; money?: boolean; date?: boolean };

function sheet(wb: ExcelJS.Workbook, name: string, cols: Col[], rows: Record<string, unknown>[]) {
  const ws = wb.addWorksheet(name, { views: [{ state: "frozen", ySplit: 1 }] });
  ws.columns = cols.map((c) => ({ header: c.header, key: c.key, width: c.width }));
  ws.getRow(1).font = { bold: true };
  for (const r of rows) ws.addRow(r);
  cols.forEach((c, i) => {
    const col = ws.getColumn(i + 1);
    if (c.money) col.numFmt = MONEY;
    if (c.date) col.numFmt = "dd mmm yyyy hh:mm";
  });
  ws.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: cols.length } };
  return ws;
}

/** A two-column summary sheet: label | amount, with bold section headings. */
function summary(wb: ExcelJS.Workbook, title: string, subtitle: string, sections: { heading: string; rows: [string, number | string][] }[]) {
  const ws = wb.addWorksheet("Summary");
  ws.columns = [{ width: 46 }, { width: 18 }];
  ws.addRow(["Hazina"]).font = { bold: true, color: { argb: "FF1D4ED8" } };
  ws.addRow([title]).font = { bold: true, size: 14 };
  ws.addRow([subtitle]).font = { color: { argb: "FF666666" } };
  for (const sec of sections) {
    ws.addRow([]);
    ws.addRow([sec.heading]).font = { bold: true };
    for (const [label, value] of sec.rows) {
      const row = ws.addRow([label, typeof value === "number" ? kshNum(value) : value]);
      if (typeof value === "number") row.getCell(2).numFmt = MONEY;
      row.getCell(2).alignment = { horizontal: "right" };
    }
  }
  return ws;
}

async function finish(wb: ExcelJS.Workbook) {
  wb.creator = "Hazina";
  wb.created = new Date();
  return Buffer.from(await wb.xlsx.writeBuffer());
}

export async function monthlyWorkbook(r: MonthlyReport) {
  const wb = new ExcelJS.Workbook();
  summary(wb, `Monthly report: ${formatMonth(r.month)}${r.current ? " (so far)" : ""}`, `${r.first} to ${r.lastDay} · prepared ${r.preparedOn}`, [
    {
      heading: "Group money",
      rows: [
        ["At the start", r.opening.total],
        ["Money in", r.totalIn],
        ["Money out", -r.totalOut],
        ...(r.transfersIn !== r.transfersOut ? [["Other movements", r.transfersIn - r.transfersOut] as [string, number]] : []),
        [r.current ? "Now" : "At the end", r.closing.total],
        ["Check (start + in - out = end)", r.difference === 0 ? "OK" : `Off by ${(r.difference / 100).toFixed(2)}`],
      ],
    },
    {
      heading: "Balance check",
      rows: [
        ...[balanceWords(r.balance.wallet, "wallet"), ...(r.balance.cash ? [balanceWords(r.balance.cash, "cash")] : [])].map((b) => [b.label, b.value] as [string, string]),
        ["Result", !r.balance.wallet ? "Not checked this month" : r.balance.balanced ? "Balanced" : "Difference to find"],
      ],
    },
    {
      heading: r.current ? "Where it is now" : "Where it was at the end",
      rows: [
        ["Group wallet", r.closing.wallet],
        ["Cash on hand", r.closing.cashOnHand],
        ["Kitty", r.closing.kitty],
        ["Held for open activities", r.closing.held],
        ["Not yet sorted", r.closing.notSorted],
      ],
    },
    { heading: "Money in, by purpose", rows: r.moneyIn.map((t) => [t.label, t.amount]) },
    { heading: "Money out, by purpose", rows: r.moneyOut.map((t) => [t.label, t.amount]) },
    {
      heading: "Kitty",
      rows: [
        ["At the start", r.kitty.opening],
        ...r.kitty.moves.map((e) => [e.label, e.direction === "in" ? e.amount : -e.amount] as [string, number]),
        ...(r.kitty.advancesChange !== 0 ? [["Advances to open activities", r.kitty.advancesChange] as [string, number]] : []),
        ...(r.kitty.unsortedOutChange !== 0 ? [["Spending not yet sorted", r.kitty.unsortedOutChange] as [string, number]] : []),
        [r.current ? "Now" : "At the end", r.kitty.closing],
      ],
    },
    {
      heading: "Needs attention",
      rows: [
        [`Payments not yet sorted (${r.attention.unsortedCount})`, r.attention.unsortedAmount],
        [`Cash not yet deposited (${r.attention.cashCount})`, r.attention.cashAmount],
      ],
    },
  ]);
  sheet(
    wb,
    "Activities",
    [
      { header: "Activity", key: "name", width: 26 },
      { header: "Status", key: "status", width: 14 },
      { header: "Collected", key: "collected", width: 13, money: true },
      { header: "Expected", key: "expected", width: 13, money: true },
      { header: "Members paid", key: "paid", width: 13 },
      { header: "Members on the list", key: "participants", width: 18 },
      { header: "Spent", key: "spent", width: 13, money: true },
      { header: "In this month", key: "inMonth", width: 14, money: true },
      { header: "Out this month", key: "outMonth", width: 14, money: true },
      { header: "To the kitty (closed this month)", key: "result", width: 28, money: true },
    ],
    r.activities.map((a) => ({
      name: a.name,
      status: PHASE_LABEL[a.phase],
      collected: kshNum(a.collected),
      expected: kshNum(a.expected),
      paid: a.paid,
      participants: a.participants,
      spent: kshNum(a.spent),
      inMonth: kshNum(a.collectedThisMonth),
      outMonth: kshNum(a.spentThisMonth),
      result: a.closedThisMonth ? kshNum(a.resultToKitty ?? 0) : null,
    })),
  );
  sheet(
    wb,
    "Transactions",
    [
      { header: "When (EAT)", key: "at", width: 18, date: true },
      { header: "Account", key: "account", width: 13 },
      { header: "Who", key: "who", width: 28 },
      { header: "What for", key: "purpose", width: 48 },
      { header: "Receipt", key: "receipt", width: 13 },
      { header: "In", key: "in", width: 12, money: true },
      { header: "Out", key: "out", width: 12, money: true },
      { header: "Kind", key: "kind", width: 10 },
      { header: "Late", key: "late", width: 6 },
      { header: "Note", key: "note", width: 30 },
    ],
    r.lines.map((l) => ({
      at: eat(l.at),
      account: l.account === "cash" ? "Cash on hand" : "Group wallet",
      who: l.who,
      purpose: l.purpose,
      receipt: l.receipt ?? "",
      in: l.direction === "in" ? kshNum(l.amount) : null,
      out: l.direction === "out" ? kshNum(l.amount) : null,
      kind: l.kind === "transfer" ? "Transfer" : l.unsorted ? "To sort" : l.direction === "in" ? "In" : "Out",
      late: l.late ? "Yes" : "",
      note: l.note ?? "",
    })),
  );
  return finish(wb);
}

export async function activityWorkbook(r: ActivityReport) {
  const st = r.status;
  const a = st.activity;
  const counted = st.participants.filter((p) => p.standing !== "withdrawn");
  const wb = new ExcelJS.Workbook();
  summary(wb, a.name, `${PHASE_LABEL[st.phase]} · fee ${(a.feePerMember / 100).toFixed(0)} per member · deadline ${a.deadline} · prepared ${r.preparedOn}`, [
    {
      heading: "Collected",
      rows: [
        ["From members", st.fromMembers],
        ["Church support", st.otherIncome],
        ["Total collected", st.collected],
        [`Expected (${counted.length} members)`, st.expected],
      ],
    },
    {
      heading: "Spent",
      rows: [
        ["Budget", st.plannedTotal],
        ["Spent", st.spent],
        [a.status === "closed" ? "Moved to the kitty" : "Surplus / shortfall so far", r.result],
      ],
    },
  ]);
  sheet(
    wb,
    "Members",
    [
      { header: "Member", key: "name", width: 28 },
      { header: "Status", key: "status", width: 12 },
      { header: "Paid", key: "paid", width: 12, money: true },
      { header: "Balance", key: "balance", width: 12, money: true },
      { header: "Last paid (EAT)", key: "last", width: 18, date: true },
    ],
    st.participants.map((p) => ({
      name: p.name,
      status: STANDING_LABEL[p.standing],
      paid: kshNum(p.paid),
      balance: p.standing === "withdrawn" ? null : kshNum(Math.max(0, p.balance)),
      last: p.lastPaidAt ? eat(p.lastPaidAt) : null,
    })),
  );
  if (st.budget.length)
    sheet(
      wb,
      "Budget",
      [
        { header: "Item", key: "name", width: 24 },
        { header: "Priced", key: "basis", width: 12 },
        { header: "Amount", key: "amount", width: 12, money: true },
        { header: "People", key: "people", width: 8 },
        { header: "Budget", key: "planned", width: 13, money: true },
        { header: "Spent", key: "spent", width: 13, money: true },
        { header: "Note", key: "note", width: 20 },
        { header: "Supplier", key: "supplier", width: 22 },
      ],
      [
        ...st.budget.map((b) => ({
          name: b.name,
          basis: b.basis === "per_member" ? "Per person" : "Fixed total",
          amount: kshNum(b.amount),
          people: b.basis === "per_member" ? b.headcount : null,
          planned: kshNum(b.planned),
          spent: kshNum(b.spent),
          note: b.note,
          supplier: b.supplier,
        })),
        ...(st.unbudgetedSpent > 0 ? [{ name: UNLINKED_SPENDING, basis: "", amount: null, people: null, planned: null, spent: kshNum(st.unbudgetedSpent), note: "Organising secretary, M-PESA charges", supplier: null }] : []),
        { name: "Total", basis: "", amount: null, people: null, planned: kshNum(st.plannedTotal), spent: kshNum(st.spent), note: null, supplier: null },
      ],
    );
  const moneyCols: Col[] = [
    { header: "When (EAT)", key: "at", width: 18, date: true },
    { header: "Who", key: "who", width: 28 },
    { header: "For", key: "for", width: 28 },
    { header: "Receipt", key: "receipt", width: 13 },
    { header: "Amount", key: "amount", width: 12, money: true },
    { header: "Late", key: "late", width: 6 },
  ];
  sheet(
    wb,
    "Payments",
    moneyCols,
    r.payments.map((p) => ({ at: eat(p.occurredAt), who: p.who ?? "", for: p.member ?? p.category, receipt: p.receipt ?? "", amount: kshNum(p.amount), late: p.isLate ? "Yes" : "" })),
  );
  sheet(
    wb,
    "Costs",
    moneyCols.slice(0, 5),
    r.costs.map((c) => ({ at: eat(c.occurredAt), who: c.who ?? "", for: costPurpose(c), receipt: c.receipt ?? "", amount: kshNum(c.amount) })),
  );
  return finish(wb);
}

export async function handoverWorkbook(r: HandoverReport) {
  const p = r.position;
  const wb = new ExcelJS.Workbook();
  summary(wb, "Handover report", `As of ${r.preparedOn}`, [
    { heading: "Where the money is", rows: [...r.accounts.map((a) => [a.name, a.balance] as [string, number]), ["Total", p.total]] },
    {
      heading: "Whose it is",
      rows: [
        ["Kitty", p.kitty],
        ["Held for open activities", p.held],
        ["Not yet sorted", p.notSorted],
        ["Check (kitty history adds up)", r.difference === 0 ? "OK" : `Off by ${(r.difference / 100).toFixed(2)}`],
      ],
    },
    {
      heading: `${r.year} at a glance`,
      rows: [
        ["Members on the books", String(r.people.members)],
        ["Payers (members and guardians)", String(r.people.payers)],
        ["Into the kitty", r.kittyYear.in],
        ["Out of the kitty", -r.kittyYear.out],
        ...r.closedThisYear.map((c) => [`${c.name} (closed ${c.closedOn}) to kitty`, c.result] as [string, number]),
      ],
    },
  ]);
  sheet(
    wb,
    "Open activities",
    [
      { header: "Activity", key: "name", width: 26 },
      { header: "Status", key: "status", width: 14 },
      { header: "Deadline", key: "deadline", width: 12 },
      { header: "Collected", key: "collected", width: 13, money: true },
      { header: "Expected", key: "expected", width: 13, money: true },
      { header: "Spent", key: "spent", width: 13, money: true },
      { header: "Held", key: "held", width: 13, money: true },
      { header: "Members owing", key: "owing", width: 14 },
    ],
    r.open.map((a) => ({
      name: a.name,
      status: PHASE_LABEL[a.phase],
      deadline: a.deadline,
      collected: kshNum(a.collected),
      expected: kshNum(a.expected),
      spent: kshNum(a.spent),
      held: kshNum(a.held),
      owing: a.owing.length,
    })),
  );
  sheet(
    wb,
    "Who still owes",
    [
      { header: "Activity", key: "activity", width: 26 },
      { header: "Member", key: "name", width: 28 },
      { header: "Paid", key: "paid", width: 12, money: true },
      { header: "Balance", key: "balance", width: 12, money: true },
    ],
    r.open.flatMap((a) => a.owing.map((o) => ({ activity: a.name, name: o.name, paid: kshNum(o.paid), balance: kshNum(o.balance) }))),
  );
  sheet(
    wb,
    "Not yet sorted",
    [
      { header: "When (EAT)", key: "at", width: 18, date: true },
      { header: "From", key: "from", width: 30 },
      { header: "Receipt", key: "receipt", width: 13 },
      { header: "Amount", key: "amount", width: 12, money: true },
    ],
    r.unsorted.map((u) => ({ at: eat(u.occurredAt), from: u.from ?? "", receipt: u.receipt ?? "", amount: kshNum(u.amount) })),
  );
  sheet(
    wb,
    "Cash not deposited",
    [
      { header: "When (EAT)", key: "at", width: 18, date: true },
      { header: "From", key: "from", width: 30 },
      { header: "Amount", key: "amount", width: 12, money: true },
    ],
    r.cash.map((c) => ({ at: eat(c.occurredAt), from: c.from ?? "Cash", amount: kshNum(c.amount) })),
  );
  return finish(wb);
}
