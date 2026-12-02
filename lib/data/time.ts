// Calendar maths in East Africa Time (UTC+3, no daylight saving).

const EAT_OFFSET_MS = 3 * 3600_000;
export const DAY_MS = 86_400_000;

/** Today's calendar date in EAT as YYYY-MM-DD. */
export function eatDate(at: Date): string {
  return new Date(at.getTime() + EAT_OFFSET_MS).toISOString().slice(0, 10);
}

/** UTC instant of 00:00 EAT on a YYYY-MM-DD date. */
export function eatMidnight(isoDate: string): Date {
  return new Date(Date.parse(isoDate + "T00:00:00Z") - EAT_OFFSET_MS);
}

export function addDays(isoDate: string, days: number): string {
  return new Date(Date.parse(isoDate + "T00:00:00Z") + days * DAY_MS).toISOString().slice(0, 10);
}

/** Monday of the week containing `isoDate`. */
export function mondayOf(isoDate: string): string {
  const wd = new Date(isoDate + "T00:00:00Z").getUTCDay(); // 0 = Sunday
  return addDays(isoDate, -((wd + 6) % 7));
}

/** First day of the month `offset` months from `isoDate`'s month. */
export function monthStart(isoDate: string, offset = 0): string {
  const d = new Date(isoDate + "T00:00:00Z");
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + offset, 1)).toISOString().slice(0, 10);
}

const monthShort = new Intl.DateTimeFormat("en-GB", { month: "short", timeZone: "UTC" });
const monthLong = new Intl.DateTimeFormat("en-GB", { month: "long", year: "numeric", timeZone: "UTC" });

/** "2026-11" -> { short: "Nov", long: "November 2026" } */
export function monthLabels(ym: string) {
  const d = new Date(ym + "-01T00:00:00Z");
  return { short: monthShort.format(d), long: monthLong.format(d) };
}

/** A moment as East Africa local "YYYY-MM-DDTHH:mm" (for date and time inputs). */
export function eatLocal(at: Date): string {
  return new Date(at.getTime() + EAT_OFFSET_MS).toISOString().slice(0, 16);
}
