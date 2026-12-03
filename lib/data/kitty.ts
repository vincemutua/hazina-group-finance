import "server-only";
import { readDb } from "./sql";
import { eatDate } from "./time";
import { kittyHistory, type KittyEntry } from "@/lib/services/kitty";

// Read model for the Kitty page: the split of the group's money, the history with a running
// balance, and this year's totals. Every figure comes from the kitty service, so this page,
// the dashboard and the seed report always agree.

type Total = { label: string; amount: number };

/** Sum entries per label, largest first. */
function byLabel(entries: KittyEntry[], labelOf: (e: KittyEntry) => string): Total[] {
  const sums = new Map<string, number>();
  for (const e of entries) sums.set(labelOf(e), (sums.get(labelOf(e)) ?? 0) + e.amount);
  return [...sums].map(([label, amount]) => ({ label, amount })).sort((a, b) => b.amount - a.amount);
}

export async function getKittyPage() {
  const db = await readDb(); // signed-in check + request time
  const now = new Date();
  const { entries, position, difference } = await kittyHistory(db);
  const today = eatDate(now);
  const year = today.slice(0, 4);
  // Dated entries of this year (EAT); the opening balance isn't income.
  const thisYear = entries.filter((e) => e.at && e.kind !== "opening" && eatDate(new Date(e.at)).startsWith(year));
  const label = (e: KittyEntry) =>
    e.kind === "surplus" ? "Activity surpluses" : e.kind === "shortfall" ? "Activity shortfalls" : (e.category ?? e.label);
  const into = byLabel(thisYear.filter((e) => e.direction === "in"), label);
  const out = byLabel(thisYear.filter((e) => e.direction === "out"), label);
  const sum = (t: Total[]) => t.reduce((s, x) => s + x.amount, 0);
  return { year, today, position, entries, difference, thisYear: { in: into, out, totalIn: sum(into), totalOut: sum(out) } };
}

export type KittyPage = Awaited<ReturnType<typeof getKittyPage>>;
