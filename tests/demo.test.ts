// The demo scenario loads through the services, and every shilling adds up.

import { afterAll, beforeAll, expect, test } from "vitest";
import { sql } from "drizzle-orm";
import { testDb, eat } from "./db";
import type { Db } from "../db/client";
import { loadDemo } from "../db/seed/load";
import { balancesAt, eventTotals, flows } from "../lib/repositories/totals";
import { isDemo } from "../lib/services/settings";
import { balancesNow, loadLedger, monthly } from "../lib/repositories/ledger";
import { monthRange } from "../lib/format";

let db: Db;
let close: () => Promise<void>;
beforeAll(async () => {
  ({ db, close } = await testDb());
  await loadDemo(db, eat("2026-12-10 12:00"));
});
afterAll(() => close());

test("kitty + cash on hand = everything in − everything out", async () => {
  const b = await balancesAt(db);
  const f = await flows(db);
  expect(b.total).toBe(f.inMpesa + f.inCash - f.outMpesa - f.feesMpesa - f.outCash);
  expect(b.cashOnHand).toBe(800_00); // one Christmas Party payment in cash, not yet deposited
  expect(await isDemo(db)).toBe(true);
});

test("each closed event: kitty before + collected − spent = kitty after", async () => {
  const closed = (await db.execute(sql`SELECT id, kitty_before, kitty_after FROM events WHERE closed_at IS NOT NULL`)) as unknown as { rows: { id: number; kitty_before: number; kitty_after: number }[] };
  const totals = await eventTotals(db);
  expect(closed.rows.length).toBe(3);
  for (const e of closed.rows) {
    const t = totals.get(e.id)!;
    expect(e.kitty_before + t.collected - t.spent).toBe(e.kitty_after);
  }
});

test("the same every run", async () => {
  const { db: again, close: done } = await testDb();
  try {
    await loadDemo(again, eat("2026-12-10 12:00"));
    expect(await balancesAt(again)).toEqual(await balancesAt(db));
  } finally {
    await done();
  }
});

test("the ledger (Home and Kitty pages) agrees with the totals", async () => {
  const ledger = await loadLedger(db);
  const b = await balancesAt(db);
  expect(balancesNow(ledger)).toEqual({ kitty: b.kitty, cashOnHand: b.cashOnHand });
  const months = monthly(ledger, 12, eat("2026-12-10 12:00"));
  expect(months).toHaveLength(12);
  expect(months.at(-1)!.kitty).toBe(b.kitty);
  const aug = months.find((m) => m.month === "2026-08")!;
  const f = await flows(db, monthRange("2026-08").from, monthRange("2026-08").to);
  expect(aug.moneyIn).toBe(f.inMpesa + f.inCash);
  expect(aug.moneyOut).toBe(f.outMpesa + f.feesMpesa + f.outCash);
  expect(aug.kitty).toBe((await balancesAt(db, monthRange("2026-08").to)).kitty);
});
