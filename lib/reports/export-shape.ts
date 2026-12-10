// One shape for both exports (PDF and Excel), from a monthly sheet or a 3/6/12-month report.

import { formatMonth } from "@/lib/format";
import type { MonthlySheet, RangeReport } from "./sheet";

export type ExportReport = {
  title: string;
  period: string;
  partial: boolean;
  opening: number;
  closing: number;
  moneyIn: number;
  moneyOut: number;
  cashHeld: number;
  inRows: { label: string; amount: number }[];
  outRows: { label: string; amount: number }[];
  events: { name: string; collected: number; spent: number; result: number; paidCount: number }[];
  check: string | null;
  months: { month: string; moneyIn: number; moneyOut: number; closing: number; line: string }[];
};

export function fromSheet(s: MonthlySheet): ExportReport {
  return {
    title: `Monthly report · ${formatMonth(s.month)}`,
    period: formatMonth(s.month),
    partial: s.partial,
    opening: s.opening,
    closing: s.closing,
    moneyIn: s.moneyIn.total,
    moneyOut: s.moneyOut.total,
    cashHeld: s.cashOnHand.end - s.cashOnHand.start,
    inRows: s.moneyIn.bySource.map((r) => ({ label: r.label, amount: r.amount })),
    outRows: s.moneyOut.byItem.map((r) => ({ label: r.item, amount: r.amount })),
    events: s.events.map((e) => ({ name: e.name, collected: e.collected, spent: e.spent, result: e.result, paidCount: e.paidCount })),
    check: s.check ? s.check.text : null,
    months: [{ month: s.month, moneyIn: s.moneyIn.total, moneyOut: s.moneyOut.total, closing: s.closing, line: s.oneLine }],
  };
}

export function fromRange(r: RangeReport): ExportReport {
  const n = r.sheets.length;
  const last = r.sheets.at(-1)!;
  return {
    title: `${n}-month report · ${formatMonth(r.from)} to ${formatMonth(r.to)}`,
    period: `${formatMonth(r.from)} – ${formatMonth(r.to)}`,
    partial: last.partial,
    opening: r.opening,
    closing: r.closing,
    moneyIn: r.moneyIn.total,
    moneyOut: r.moneyOut.total,
    cashHeld: last.cashOnHand.end - r.sheets[0]!.cashOnHand.start,
    inRows: r.moneyIn.bySource.map((x) => ({ label: x.label, amount: x.amount })),
    outRows: r.moneyOut.byItem.map((x) => ({ label: x.label, amount: x.amount })),
    events: [],
    check: last.check ? `${formatMonth(last.month)}: ${last.check.text}` : null,
    months: r.sheets.map((s) => ({ month: s.month, moneyIn: s.moneyIn.total, moneyOut: s.moneyOut.total, closing: s.closing, line: s.oneLine })),
  };
}
