// The monthly report saved on the last day of each month (§8), by Vercel Cron.

import { eq } from "drizzle-orm";
import type { Db } from "@/db/client";
import { monthlyReports } from "@/db/schema";
import { eatMonth, eatToday } from "@/lib/format";
import { buildMonthlySheet } from "./sheet";

/** Is `now` the last day of the month in Nairobi? (Cron runs on days 28–31 and asks.) */
export function isLastDayOfMonth(now = new Date()) {
  return eatToday(new Date(now.getTime() + 24 * 60 * 60 * 1000)).endsWith("-01");
}

export async function saveMonthlyReport(db: Db, month = eatMonth(), now = new Date()) {
  const sheet = await buildMonthlySheet(db, month, now);
  await db
    .insert(monthlyReports)
    .values({ month, generatedAt: now, data: sheet })
    .onConflictDoUpdate({ target: monthlyReports.month, set: { generatedAt: now, data: sheet } });
  return sheet;
}

export async function savedReport(db: Db, month: string) {
  const [row] = await db.select({ generatedAt: monthlyReports.generatedAt }).from(monthlyReports).where(eq(monthlyReports.month, month));
  return row ?? null;
}
