// The Excel version: the same figures as numbers (shillings), ready for the leaders' sheet.

import ExcelJS from "exceljs";
import { formatMonth } from "@/lib/format";
import type { ExportReport } from "./export-shape";

const ksh = (c: number) => c / 100;
const MONEY = '#,##0.00;[Red]-#,##0.00';

export async function reportExcel(r: ExportReport) {
  const wb = new ExcelJS.Workbook();
  wb.creator = "Hazina";
  const ws = wb.addWorksheet("Report", { views: [{ showGridLines: false }] });
  ws.columns = [{ width: 42 }, { width: 18 }, { width: 18 }, { width: 18 }];

  const title = ws.addRow([r.title]);
  title.font = { bold: true, size: 14 };
  ws.addRow([r.partial ? "Figures so far: the month isn't over yet." : "All figures in Kenya shillings."]).font = { color: { argb: "FF55585E" }, size: 9 };
  ws.addRow([]);

  const section = (name: string) => {
    ws.addRow([]);
    const row = ws.addRow([name]);
    row.font = { bold: true };
  };
  const money = (label: string, cents: number, color?: string) => {
    const row = ws.addRow([label, ksh(cents)]);
    row.getCell(2).numFmt = MONEY;
    if (color) row.getCell(2).font = { color: { argb: color } };
    return row;
  };

  section("Kitty");
  money("Opening balance", r.opening);
  money("+ Money in", r.moneyIn, "FF00756D");
  money("− Money out", -r.moneyOut, "FFB4441C");
  if (r.cashHeld !== 0) money(r.cashHeld > 0 ? "− Cash held, not yet deposited" : "+ Cash deposited from earlier", -r.cashHeld);
  money("Closing balance", r.closing).font = { bold: true };

  section("Money in by source");
  for (const x of r.inRows) money(x.label, x.amount, "FF00756D");
  section("Money out by item");
  for (const x of r.outRows) money(x.label, x.amount, "FFB4441C");

  if (r.events.length) {
    section("Events and collections");
    const head = ws.addRow(["Name", "Collected", "Spent", "Result"]);
    head.font = { bold: true };
    for (const e of r.events) {
      const row = ws.addRow([`${e.name} (${e.paidCount} paid)`, ksh(e.collected), ksh(e.spent), ksh(e.result)]);
      [2, 3, 4].forEach((c) => (row.getCell(c).numFmt = MONEY));
    }
  }

  if (r.months.length > 1) {
    section("Month by month");
    const head = ws.addRow(["Month", "Money in", "Money out", "Kitty at month end"]);
    head.font = { bold: true };
    for (const m of r.months) {
      const row = ws.addRow([formatMonth(m.month), ksh(m.moneyIn), ksh(m.moneyOut), ksh(m.closing)]);
      [2, 3, 4].forEach((c) => (row.getCell(c).numFmt = MONEY));
    }
  }

  section("Balance check");
  ws.addRow([r.check ?? "Not checked against M-PESA yet."]);

  return Buffer.from(await wb.xlsx.writeBuffer());
}
