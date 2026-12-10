// Every report adds up: opening + money in − money out − cash still held = closing.

import { afterAll, beforeAll, expect, test } from "vitest";
import { testDb, eat } from "./db";
import type { Db } from "../db/client";
import { loadDemo } from "../db/seed/load";
import { buildMonthlySheet, buildRange } from "../lib/reports/sheet";
import { balancesAt } from "../lib/repositories/totals";

const NOW = eat("2026-12-10 12:00");
let db: Db;
let close: () => Promise<void>;
beforeAll(async () => {
  ({ db, close } = await testDb());
  await loadDemo(db, NOW);
});
afterAll(() => close());

test("each month of 2026 adds up", async () => {
  for (let m = 1; m <= 12; m++) {
    const s = await buildMonthlySheet(db, `2026-${String(m).padStart(2, "0")}`, NOW);
    const heldMore = s.cashOnHand.end - s.cashOnHand.start;
    expect(s.opening + s.moneyIn.total - s.moneyOut.total - heldMore, s.month).toBe(s.closing);
    expect(s.moneyOut.byItem.reduce((t, r) => t + r.amount, 0), s.month).toBe(s.moneyOut.total);
  }
});

test("a quiet month gets one line", async () => {
  const s = await buildMonthlySheet(db, "2026-05", NOW);
  expect(s.quiet).toBe(true);
  expect(s.oneLine).toMatch(/^No activity in May 2026 · Kitty: Ksh [\d,]+$/);
});

test("this month is figures so far, ending at the kitty now", async () => {
  const s = await buildMonthlySheet(db, "2026-12", NOW);
  expect(s.partial).toBe(true);
  expect(s.closing).toBe((await balancesAt(db, NOW)).kitty);
});

test("August: Team Building, church support and a breakdown by item", async () => {
  const s = await buildMonthlySheet(db, "2026-08", NOW);
  expect(s.events.map((e) => e.name)).toContain("Team Building 2026");
  expect(s.moneyOut.byItem.map((r) => r.item)).toEqual(expect.arrayContaining(["Transport", "Food", "M-PESA charges"]));
  expect(s.check?.difference).toBe(0);
});

test("12 months = the monthly sheets added together", async () => {
  const r = await buildRange(db, "2026-12", 12, NOW);
  expect(r.sheets).toHaveLength(12);
  expect(r.moneyIn.total).toBe(r.sheets.reduce((t, s) => t + s.moneyIn.total, 0));
  expect(r.moneyIn.bySource.reduce((t, s) => t + s.amount, 0)).toBe(r.moneyIn.total);
  expect(r.closing).toBe(r.sheets.at(-1)!.closing);
  expect(r.opening).toBe(0);
});
