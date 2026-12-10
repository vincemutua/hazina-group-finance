import "server-only";
import { eatMonth } from "@/lib/format";
import { balancesNow, eventSeries, loadLedger, monthly } from "@/lib/repositories/ledger";
import { describeCheck, latestCheck } from "@/lib/services/balance";
import { listEvents } from "./events";
import { readDb } from "./read";

/** Home (§9.1): what matters right now. */
export async function getHome() {
  const db = await readDb();
  const [ledger, evs, check] = await Promise.all([loadLedger(db), listEvents(), latestCheck(db, eatMonth())]);
  const months = monthly(ledger, 12);
  const now = balancesNow(ledger);
  const thisMonth = months.at(-1)!;
  const lastMonth = months.at(-2)!;
  const current = evs.filter((e) => e.tab === "current").sort((a, b) => a.eventDate.localeCompare(b.eventDate))[0] ?? null;
  const upcoming = evs.filter((e) => e.tab === "upcoming").slice(0, 2);

  return {
    kitty: now.kitty,
    cashOnHand: now.cashOnHand,
    change: now.kitty - lastMonth.kitty,
    months,
    thisMonth,
    lastMonth,
    current: current && { ...current, series: eventSeries(ledger, current.id) },
    upcoming,
    recent: ledger.entries.slice(-6).reverse(),
    check: check ? { difference: check.difference, text: describeCheck(check.difference), at: check.checkedAt } : null,
  };
}
