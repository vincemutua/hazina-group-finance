import "server-only";
import { eatMonth } from "@/lib/format";
import { buildMonthlySheet, buildRange } from "@/lib/reports/sheet";
import { savedReport } from "@/lib/reports/save";
import { balancesAt } from "@/lib/repositories/totals";
import { readDb } from "./read";

export async function getReport(month: string, range: 1 | 3 | 6 | 12) {
  const db = await readDb();
  if (range === 1) {
    const [sheet, saved, now] = await Promise.all([buildMonthlySheet(db, month), savedReport(db, month), balancesAt(db)]);
    return { kind: "month" as const, sheet, saved, kittyNow: now.kitty, current: month === eatMonth() };
  }
  return { kind: "range" as const, report: await buildRange(db, month, range) };
}
