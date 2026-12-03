import "server-only";
import { readDb } from "./sql";
import { eatDate } from "./time";
import * as acts from "@/lib/repositories/activities";
import { activityReport, handoverReport, monthBounds, monthlyReport, reportMonths } from "@/lib/services/reports";

// Read models for the Reports pages and downloads. Every figure comes from the reports
// service, so the screen, the PDF and the Excel file always show the same numbers.

export async function getReportsIndex() {
  const db = await readDb(); // signed-in check + request time
  const now = new Date();
  const [months, list] = await Promise.all([reportMonths(db, now), acts.allActivities(db)]);
  return {
    thisMonth: eatDate(now).slice(0, 7),
    months,
    activities: list
      .map((a) => ({ id: a.id, name: a.name, status: a.status, activityDate: a.activityDate }))
      .sort((a, b) => b.activityDate.localeCompare(a.activityDate) || b.id - a.id),
  };
}

/** null when the month isn't valid or hasn't started. */
export async function getMonthlyReport(month: string) {
  try {
    monthBounds(month);
  } catch {
    return null;
  }
  const db = await readDb();
  const now = new Date();
  if (monthBounds(month).from > now) return null;
  return monthlyReport(db, month, now);
}

export async function getActivityReport(id: number) {
  if (!Number.isInteger(id) || id <= 0) return null;
  const db = await readDb();
  return activityReport(db, id);
}

export async function getHandoverReport() {
  const db = await readDb();
  return handoverReport(db);
}
