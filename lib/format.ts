// Money is always integer cents. These helpers only format; they never do float maths on stored values.

const wholeFormatter = new Intl.NumberFormat("en-KE", { maximumFractionDigits: 0 });

export type KshParts = { sign: string; whole: string; decimals: string };

export function kshParts(cents: number): KshParts {
  const abs = Math.abs(Math.trunc(cents));
  return {
    sign: cents < 0 ? "−" : "",
    whole: wholeFormatter.format(Math.floor(abs / 100)),
    decimals: "." + String(abs % 100).padStart(2, "0"),
  };
}

/** "Ksh 25,230.00" */
export function formatKsh(cents: number, { decimals = true } = {}): string {
  const p = kshParts(cents);
  return `${p.sign}Ksh ${p.whole}${decimals ? p.decimals : ""}`;
}

/**
 * Axis ticks in shillings: in full under 10,000 ("0", "2,500"), compact at or above it
 * ("10K", "12.5K"). The unit (Ksh) goes in the chart subtitle, not on every tick.
 */
export function formatAxisKsh(cents: number): string {
  const shillings = Math.round(cents / 100);
  if (Math.abs(shillings) >= 10_000) {
    const k = shillings / 1000;
    return `${Number.isInteger(k) ? k : k.toFixed(1)}K`;
  }
  return wholeFormatter.format(shillings);
}

/** "Ksh 2.1K" / "Ksh 950": short values for tight direct labels. */
export function formatKshShort(cents: number): string {
  const shillings = Math.round(cents / 100);
  if (Math.abs(shillings) >= 1000) {
    const k = shillings / 1000;
    return `Ksh ${k >= 100 ? Math.round(k) : k.toFixed(1)}K`;
  }
  return `Ksh ${shillings}`;
}

/** Percentage change, one decimal place. Returns null when there is no baseline. */
export function percentChange(current: number, previous: number): number | null {
  if (previous === 0) return null;
  return Math.round(((current - previous) / previous) * 1000) / 10;
}

const EAT = "Africa/Nairobi";

const dateTimeFormatter = new Intl.DateTimeFormat("en-GB", {
  timeZone: EAT,
  day: "numeric",
  month: "short",
  hour: "2-digit",
  minute: "2-digit",
  hour12: false,
});

const longDateFormatter = new Intl.DateTimeFormat("en-GB", {
  timeZone: EAT,
  weekday: "long",
  day: "numeric",
  month: "long",
  year: "numeric",
});

/** "28 Nov, 09:14" in East Africa Time. Call on the server and pass strings to client components. */
export function formatDateTimeEAT(at: string | Date): string {
  return dateTimeFormatter.format(new Date(at));
}

/** "Saturday 28 November 2026" in East Africa Time. */
export function formatLongDateEAT(iso: string): string {
  return longDateFormatter.format(new Date(iso));
}

export function initials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]!.toUpperCase())
    .join("");
}

const utcDayFormatter = new Intl.DateTimeFormat("en-GB", {
  timeZone: "UTC",
  weekday: "short",
  day: "numeric",
  month: "short",
});
const utcShortFormatter = new Intl.DateTimeFormat("en-GB", {
  timeZone: "UTC",
  day: "numeric",
  month: "short",
});

/** Calendar-date labels for YYYY-MM-DD strings: "Sun 22 Nov" / "22 Nov". */
export function formatCalendarDay(isoDate: string, { weekday = true } = {}): string {
  const d = new Date(isoDate + "T00:00:00Z");
  return (weekday ? utcDayFormatter : utcShortFormatter).format(d).replace(",", "");
}

const eatTime = new Intl.DateTimeFormat("en-GB", { timeZone: EAT, hour: "2-digit", minute: "2-digit", hour12: false });
const eatDayLabel = new Intl.DateTimeFormat("en-GB", { timeZone: EAT, weekday: "short", day: "numeric", month: "short" });
const eatYmd = new Intl.DateTimeFormat("en-CA", { timeZone: EAT, year: "numeric", month: "2-digit", day: "2-digit" });

/**
 * "Today, 09:14" / "Yesterday, 21:47" / "Sat 29 Nov, 20:05" in East Africa Time.
 * `today` is the current EAT date (YYYY-MM-DD) from the server, so labels never depend on the device clock.
 */
export function formatWhenEAT(at: string | Date, today: string): string {
  const d = new Date(at);
  const day = eatYmd.format(d);
  const yesterday = new Date(Date.parse(today + "T00:00:00Z") - 86_400_000).toISOString().slice(0, 10);
  const label = day === today ? "Today" : day === yesterday ? "Yesterday" : eatDayLabel.format(d).replace(",", "");
  return `${label}, ${eatTime.format(d)}`;
}

const monthNameFormatter = new Intl.DateTimeFormat("en-GB", { month: "long", year: "numeric", timeZone: "UTC" });

/** "2026-11" -> "November 2026" */
export function formatMonth(month: string): string {
  return monthNameFormatter.format(new Date(`${month}-01T00:00:00Z`));
}
