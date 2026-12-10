import "server-only";
import { asc, ne } from "drizzle-orm";
import { events } from "@/db/schema";
import { eatMonth } from "@/lib/format";
import { balancesNow, loadLedger, monthly, type Entry } from "@/lib/repositories/ledger";
import { pendingCash } from "@/lib/services/cash";
import { toEatInput } from "@/lib/format";
import type { Purpose } from "@/lib/validation/schemas";
import { readDb } from "./read";

export type KittyFilters = { dir: "all" | "in" | "out"; month: string; event: number | null; source: Purpose | "" };

/** Kitty (§9.2): every shilling in and out, filtered, newest first, grouped by date. */
export async function getKitty(f: KittyFilters) {
  const db = await readDb();
  const [ledger, cash, evs] = await Promise.all([
    loadLedger(db),
    pendingCash(db),
    db.select({ id: events.id, name: events.name, type: events.type }).from(events).where(ne(events.type, "registration")).orderBy(asc(events.eventDate)),
  ]);
  const shown = ledger.entries
    .filter((e: Entry) => {
      if (f.dir === "in" && e.kind !== "in") return false;
      if (f.dir === "out" && e.kind !== "out") return false;
      if (f.month && e.month !== f.month) return false;
      if (f.event && e.eventId !== f.event) return false;
      if (f.source && e.purpose !== f.source) return false;
      return true;
    })
    .reverse();
  const groups: { day: string; entries: Entry[] }[] = [];
  for (const e of shown) {
    const g = groups.at(-1);
    if (g?.day === e.day) g.entries.push(e);
    else groups.push({ day: e.day, entries: [e] });
  }
  const months = [...new Set(ledger.entries.map((e) => e.month))].sort().reverse();
  if (!months.includes(eatMonth())) months.unshift(eatMonth());

  return {
    ...balancesNow(ledger),
    opening: ledger.opening,
    series: monthly(ledger, 12),
    groups,
    totals: {
      in: shown.filter((e) => e.kind === "in").reduce((s, e) => s + e.amount, 0),
      out: shown.filter((e) => e.kind === "out").reduce((s, e) => s + e.amount + e.fee, 0),
      count: shown.length,
    },
    months,
    events: evs,
    pendingCash: cash.map((c) => ({ id: c.id, name: c.payerName, amount: c.amount, paidAt: c.paidAt })),
    now: toEatInput(new Date()),
  };
}
