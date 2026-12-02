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

/** Short axis labels: "Ksh 12k", "Ksh 950". */
export function formatKshCompact(cents: number): string {
  const shillings = cents / 100;
  if (Math.abs(shillings) >= 1000) {
    return `Ksh ${(shillings / 1000).toFixed(shillings % 1000 === 0 ? 0 : 1)}k`;
  }
  return `Ksh ${Math.round(shillings)}`;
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
export function formatDateTimeEAT(iso: string): string {
  return dateTimeFormatter.format(new Date(iso));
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
