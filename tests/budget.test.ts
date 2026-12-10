// Events the church covers (fully or in part): the church sends the budget to the line, the
// group organizes, planned vs actual per item, and what's left goes to the kitty.

import { afterAll, beforeAll, expect, test } from "vitest";
import { testDb, eat } from "./db";
import type { Db } from "../db/client";
import { balancesAt, eventTotals, spendingByItem } from "../lib/repositories/totals";
import { closeEvent, compareBudget, createEvent, getBudget, reopenEvent, setBudget } from "../lib/services/events";
import { recordMoneyIn, type MoneyIn } from "../lib/services/money-in";
import { recordMoneyOut, type MoneyOut } from "../lib/services/money-out";
import { createPerson } from "../lib/services/people";

const NOW = eat("2026-12-10 12:00");
const ksh = (n: number) => n * 100;
let refN = 0;
const ref = () => `BUD${String(++refN).padStart(7, "0")}`;
let db: Db;
let close: () => Promise<void>;
beforeAll(async () => {
  ({ db, close } = await testDb());
});
afterAll(() => close());

const moneyIn = (over: Partial<MoneyIn>): MoneyIn => ({
  method: "mpesa",
  mpesaRef: ref(),
  payerName: "KCB BANK",
  phoneMasked: "",
  amount: ksh(100),
  paidAt: eat("2026-06-01 10:00"),
  thirdParty: false,
  purpose: "church",
  eventId: null,
  memberIds: [],
  newMembers: [],
  newRole: "member",
  note: "",
  ...over,
});
const moneyOut = (over: Partial<MoneyOut>): MoneyOut => ({
  method: "mpesa",
  mpesaRef: ref(),
  recipientName: "SUPER METRO",
  phoneMasked: "",
  amount: ksh(1000),
  fee: 0,
  paidAt: eat("2026-06-10 10:00"),
  throughPerson: false,
  item: "Transport",
  breakdown: [],
  eventId: null,
  note: "",
  ...over,
});

test("church covers everything: free for members, planned vs actual, leftover to the kitty", async () => {
  const e = await createEvent(db, { type: "event", name: "Youth Day", venue: "", eventDate: "2026-06-20", amountPerPerson: 0 });
  await setBudget(db, e.id, [
    { item: "transport", amount: ksh(15000) },
    { item: "Food", amount: ksh(20000) },
  ]);
  expect((await getBudget(db, e.id)).map((b) => b.item)).toEqual(["Transport", "Food"]); // tidied to the known items

  const before = (await balancesAt(db)).kitty;
  await recordMoneyIn(db, moneyIn({ eventId: e.id, amount: ksh(35000) }), NOW);
  await recordMoneyOut(db, moneyOut({ eventId: e.id, amount: ksh(14000), fee: ksh(50) }), NOW);
  await recordMoneyOut(db, moneyOut({ eventId: e.id, recipientName: "MAMA OLIECH", item: "Food", amount: ksh(21000), fee: ksh(50), paidAt: eat("2026-06-19 10:00") }), NOW);

  const c = compareBudget(await getBudget(db, e.id), await spendingByItem(db, { eventId: e.id }));
  expect(c.rows).toEqual([
    { item: "Transport", planned: ksh(15000), spent: ksh(14000) },
    { item: "Food", planned: ksh(20000), spent: ksh(21000) },
    { item: "M-PESA charges", planned: 0, spent: ksh(100) },
  ]);
  expect(c.total).toEqual({ planned: ksh(35000), spent: ksh(35100) });

  const t = (await eventTotals(db, [e.id])).get(e.id)!;
  expect(t.fromChurch).toBe(ksh(35000));
  expect(t.paidCount).toBe(0); // nobody paid: the secretary keeps who's going

  // Spent 100 more than the church sent: the kitty covers the gap.
  const r = await closeEvent(db, e.id);
  expect(r.result).toBe(-ksh(100));
  expect(r.kittyAfter).toBe(before - ksh(100));
});

test("church covers part: members pay a smaller fee, and both show as come in", async () => {
  const e = await createEvent(db, { type: "event", name: "Retreat", venue: "", eventDate: "2026-08-20", amountPerPerson: ksh(500) });
  const ann = await createPerson(db, { fullName: "Ann Wairimu" });
  await recordMoneyIn(db, moneyIn({ eventId: e.id, amount: ksh(20000), paidAt: eat("2026-08-01 10:00") }), NOW);
  await recordMoneyIn(db, moneyIn({ purpose: "event", payerName: "ANN WAIRIMU", eventId: e.id, memberIds: [ann.id], amount: ksh(500), paidAt: eat("2026-08-02 10:00") }), NOW);
  const t = (await eventTotals(db, [e.id])).get(e.id)!;
  expect(t.collected).toBe(ksh(20500));
  expect(t.fromChurch).toBe(ksh(20000));
  expect(t.fromMembers).toBe(ksh(500));
});

test("budget rules: same item twice refused, closed events locked, spending not planned is listed", async () => {
  const e = await createEvent(db, { type: "event", name: "Sports Day", venue: "", eventDate: "2026-09-05", amountPerPerson: 0 });
  await expect(setBudget(db, e.id, [{ item: "Water", amount: ksh(500) }, { item: "water", amount: ksh(300) }])).rejects.toThrow(/twice/);
  await setBudget(db, e.id, [{ item: "Water", amount: ksh(500) }]);
  await recordMoneyIn(db, moneyIn({ eventId: e.id, amount: ksh(2000), paidAt: eat("2026-09-01 10:00") }), NOW);
  await recordMoneyOut(db, moneyOut({ eventId: e.id, recipientName: "SPORTS SHOP", item: "Balls", amount: ksh(1200), paidAt: eat("2026-09-02 10:00") }), NOW);
  const c = compareBudget(await getBudget(db, e.id), await spendingByItem(db, { eventId: e.id }));
  expect(c.rows).toContainEqual({ item: "Balls", planned: 0, spent: ksh(1200) });
  await closeEvent(db, e.id);
  await expect(setBudget(db, e.id, [])).rejects.toThrow(/closed/);
  await reopenEvent(db, e.id);
  await setBudget(db, e.id, []);
  expect(await getBudget(db, e.id)).toEqual([]);
});
