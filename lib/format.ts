// Money and dates, the same everywhere. Money is whole cents (Ksh × 100); every date and time
// is read and shown in East Africa Time (requirements §12).

import { formatInTimeZone, fromZonedTime } from "date-fns-tz";

export const EAT = "Africa/Nairobi";

const group = new Intl.NumberFormat("en-KE", { maximumFractionDigits: 0 });

/** "1,234" and ".50" for 123450 cents: the big number and its small decimals. */
export function splitKsh(cents: number) {
  const abs = Math.abs(Math.round(cents));
  return { whole: group.format(Math.floor(abs / 100)), decimals: "." + String(abs % 100).padStart(2, "0") };
}

/**
 * "Ksh 1,234.50". `sign` adds "+" or "−" (money in / out never relies on colour alone).
 * `decimals: false` drops the cents ("Ksh 1,235", rounded).
 */
export function formatKsh(cents: number, { decimals = true, sign = false }: { decimals?: boolean; sign?: boolean } = {}) {
  const prefix = sign ? (cents > 0 ? "+" : cents < 0 ? "−" : "") : cents < 0 ? "−" : "";
  if (!decimals) return `${prefix}Ksh ${group.format(Math.round(Math.abs(cents) / 100))}`;
  const { whole, decimals: d } = splitKsh(cents);
  return `${prefix}Ksh ${whole}${d}`;
}

/** Shillings typed by the treasurer ("1,200" or "1200.50") to cents; null if it isn't a number. */
export function toCents(input: string | number): number | null {
  const s = String(input).replace(/[,\s]|ksh/gi, "");
  if (!/^\d+(\.\d{1,2})?$/.test(s)) return null;
  return Math.round(Number(s) * 100);
}

/** Cents → what goes in an amount box ("1200" or "1200.50"). */
export const centsToInput = (c: number) => (c % 100 ? (c / 100).toFixed(2) : String(c / 100));

/** Today's date in Nairobi, "YYYY-MM-DD". */
export function eatToday(now = new Date()) {
  return formatInTimeZone(now, EAT, "yyyy-MM-dd");
}

/** "YYYY-MM" for a moment, in Nairobi. */
export function eatMonth(at: Date | string = new Date()) {
  return formatInTimeZone(typeof at === "string" ? new Date(at) : at, EAT, "yyyy-MM");
}

/** "2026-12-02T09:14" (a time on a Nairobi clock) to the real moment. */
export function fromEat(local: string) {
  return fromZonedTime(local.length === 10 ? `${local}T00:00` : local, EAT);
}

/** A moment as "2026-12-02T09:14" on a Nairobi clock (for datetime-local inputs). */
export function toEatInput(at: Date) {
  return formatInTimeZone(at, EAT, "yyyy-MM-dd'T'HH:mm");
}

/** "Sat 14 Feb 2026" for a calendar date ("YYYY-MM-DD"). `year: false` drops the year. */
export function formatDay(isoDate: string, { year = true, weekday = true }: { year?: boolean; weekday?: boolean } = {}) {
  const d = new Date(`${isoDate}T12:00:00Z`);
  return new Intl.DateTimeFormat("en-GB", {
    timeZone: "UTC",
    weekday: weekday ? "short" : undefined,
    day: "numeric",
    month: "short",
    year: year ? "numeric" : undefined,
  })
    .format(d)
    .replace(",", "");
}

/** "14 Feb 2026, 09:14" for a moment, in Nairobi. */
export function formatWhen(at: Date | string) {
  return formatInTimeZone(typeof at === "string" ? new Date(at) : at, EAT, "d MMM yyyy, HH:mm");
}

/** "09:14" for a moment, in Nairobi. */
export function formatTime(at: Date | string) {
  return formatInTimeZone(typeof at === "string" ? new Date(at) : at, EAT, "HH:mm");
}

/** "December 2026" for "2026-12"; `short` gives "Dec". */
export function formatMonth(month: string, { short = false }: { short?: boolean } = {}) {
  const d = new Date(`${month}-15T12:00:00Z`);
  return new Intl.DateTimeFormat("en-GB", { timeZone: "UTC", month: short ? "short" : "long", year: short ? undefined : "numeric" }).format(d);
}

/** The month before or after "YYYY-MM". */
export function shiftMonth(month: string, by: number) {
  const [y, m] = month.split("-").map(Number) as [number, number];
  const d = new Date(Date.UTC(y, m - 1 + by, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
}

/** The first moment of a month and of the next one, in Nairobi. */
export function monthRange(month: string) {
  return { from: fromEat(`${month}-01`), to: fromEat(`${shiftMonth(month, 1)}-01`) };
}

/** Whole days from `from` to `to` (both "YYYY-MM-DD"). */
export function daysBetween(from: string, to: string) {
  return Math.round((Date.parse(to) - Date.parse(from)) / 86_400_000);
}

/** "MW" for "Mary Wanjiku": initials avatars. */
export function initials(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  return ((parts[0]?.[0] ?? "") + (parts.length > 1 ? (parts.at(-1)?.[0] ?? "") : "")).toUpperCase();
}
