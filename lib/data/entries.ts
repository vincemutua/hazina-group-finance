import "server-only";
import { sql } from "drizzle-orm";
import { num, readDb, rows } from "./sql";
import * as acts from "@/lib/repositories/activities";
import { listCategories } from "@/lib/repositories/reference";
import { KITTY_EXPENSE } from "@/lib/services/expenses";

/** What the Add entry form offers: open activities with their budget lines, and kitty categories. */
export async function getEntryOptions() {
  const db = await readDb(); // signed-in check + request time
  const [open, cats] = await Promise.all([acts.openActivities(db), listCategories(db)]);
  const activities = await Promise.all(
    open.map(async (a) => ({
      id: a.id,
      name: a.name,
      services: (await acts.servicesOf(db, a.id)).map((s) => ({ id: s.id, name: s.name })),
    })),
  );
  const kitty = cats
    .filter((c) => (KITTY_EXPENSE as readonly string[]).includes(c.slug))
    .map((c) => ({ slug: c.slug as (typeof KITTY_EXPENSE)[number], name: c.name }));
  return { activities, kitty };
}

export type EntryOptions = Awaited<ReturnType<typeof getEntryOptions>>;

/** Cash received that hasn't been deposited to the group wallet yet (requirements §4.4). */
export async function getUndepositedCash() {
  await readDb();
  const list = await rows<{ id: number; occurred_at: string; amount: string; counterparty_name: string | null; note: string | null; status: string }>(sql`
    SELECT t.id, t.occurred_at, t.amount, t.counterparty_name, t.note, t.status
    FROM transactions t JOIN accounts a ON a.id = t.account_id
    WHERE a.slug = 'cash' AND t.type = 'payment_in' AND t.direction = 'in' AND t.status <> 'not_group'
      AND NOT EXISTS (SELECT 1 FROM cash_deposits cd WHERE cd.cash_transaction_id = t.id)
    ORDER BY t.occurred_at`);
  return list.map((t) => ({
    id: t.id,
    occurredAt: new Date(t.occurred_at).toISOString(),
    amount: num(t.amount),
    from: t.counterparty_name ?? "Cash",
    note: t.note,
    sorted: t.status === "sorted",
  }));
}

export type CashEntry = Awaited<ReturnType<typeof getUndepositedCash>>[number];
