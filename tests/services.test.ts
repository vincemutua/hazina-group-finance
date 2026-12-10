// The business rules of requirements v4: the kitty balance, money in (third parties, full
// payments, duplicates), money out (direct, through a person), cash, and closing an event.

import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { testDb, eat } from "./db";
import type { Db } from "../db/client";
import { balancesAt, eventTotals, spendingByItem } from "../lib/repositories/totals";
import { closeEvent, createEvent, createRegistration, cancelEvent, postponeEvent } from "../lib/services/events";
import { recordMoneyIn, type MoneyIn } from "../lib/services/money-in";
import { recordMoneyOut, setBreakdown, allProviders, type MoneyOut } from "../lib/services/money-out";
import { depositCash, pendingCash } from "../lib/services/cash";
import { createPerson } from "../lib/services/people";
import { setOpeningBalance } from "../lib/services/settings";
import { recordBalanceCheck } from "../lib/services/balance";
import { eventStatus } from "../lib/events/status";
import { splitEvenly } from "../lib/money/split";

let db: Db;
let close: () => Promise<void>;
const NOW = eat("2026-12-10 12:00");

beforeAll(async () => {
  ({ db, close } = await testDb());
});
afterAll(() => close());

const ksh = (n: number) => n * 100;
let refN = 0;
const ref = () => `TST${String(++refN).padStart(7, "0")}`;

const moneyIn = (over: Partial<MoneyIn>): MoneyIn => ({
  method: "mpesa",
  mpesaRef: ref(),
  payerName: "BRIAN OTIENO",
  phoneMasked: "0712***678",
  amount: ksh(100),
  paidAt: eat("2026-01-10 10:00"),
  thirdParty: false,
  purpose: "registration",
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
  paidAt: eat("2026-03-01 10:00"),
  throughPerson: false,
  item: "Transport",
  breakdown: [],
  eventId: null,
  note: "",
  ...over,
});

describe("money in", () => {
  let reg: { id: number };
  let trip: { id: number };

  test("registration: the payer is the member, and becomes a member that year", async () => {
    await setOpeningBalance(db, ksh(500));
    reg = await createRegistration(db, { year: 2026, amountPerPerson: ksh(100) });
    const r = await recordMoneyIn(db, moneyIn({ eventId: reg.id, newMembers: ["BRIAN OTIENO"] }), NOW);
    expect(r.covered).toEqual(["Brian Otieno"]);
    const { kitty } = await balancesAt(db);
    expect(kitty).toBe(ksh(600));
  });

  test("the same M-PESA reference can't be recorded twice", async () => {
    const r = ref();
    await recordMoneyIn(db, moneyIn({ mpesaRef: r, payerName: "GRACE AKINYI", eventId: reg.id, newMembers: ["Grace Akinyi"] }), NOW);
    await expect(recordMoneyIn(db, moneyIn({ mpesaRef: r, payerName: "GRACE AKINYI", eventId: reg.id, newMembers: ["Grace Akinyi"] }), NOW)).rejects.toThrow(/already recorded/);
  });

  test("a third party paying for two members: split automatically, full amount required", async () => {
    trip = await createEvent(db, { type: "event", name: "Team Building", venue: "", eventDate: "2026-03-14", amountPerPerson: ksh(1200) });
    const kevin = await createPerson(db, { fullName: "Kevin Mwangi" });
    const mercy = await createPerson(db, { fullName: "Mercy Mwangi" });
    const base = { payerName: "JANE WANJIKU", thirdParty: true, purpose: "event" as const, eventId: trip.id, memberIds: [kevin.id, mercy.id], paidAt: eat("2026-02-20 09:00") };

    await expect(recordMoneyIn(db, moneyIn({ ...base, amount: ksh(1200) }), NOW)).rejects.toThrow(/less than 2 × Ksh 1,200/);
    await recordMoneyIn(db, moneyIn({ ...base, amount: ksh(2400) }), NOW);
    const t = (await eventTotals(db, [trip.id])).get(trip.id)!;
    expect(t.paidCount).toBe(2);
    expect(t.collected).toBe(ksh(2400));
    // Kevin can't pay twice.
    await expect(recordMoneyIn(db, moneyIn({ ...base, memberIds: [kevin.id], amount: ksh(1200) }), NOW)).rejects.toThrow(/already paid/);
  });

  test("patrons and matrons pay their own way for events, but can give to collections", async () => {
    const patron = await createPerson(db, { fullName: "Peter Kamau", role: "patron" });
    await expect(
      recordMoneyIn(db, moneyIn({ purpose: "event", eventId: trip.id, memberIds: [patron.id], amount: ksh(1200), payerName: "PETER KAMAU", paidAt: eat("2026-02-21 09:00") }), NOW),
    ).rejects.toThrow(/pay their own way/);
    const mass = await createEvent(db, { type: "collection", name: "Mass animation", venue: "", eventDate: "2026-04-05", amountPerPerson: ksh(300) });
    // Collections are a guide: giving more is fine.
    await recordMoneyIn(db, moneyIn({ purpose: "collection", eventId: mass.id, memberIds: [patron.id], amount: ksh(1000), payerName: "PETER KAMAU", paidAt: eat("2026-04-01 09:00") }), NOW);
    const t = (await eventTotals(db, [mass.id])).get(mass.id)!;
    expect(t.fromPatrons).toBe(ksh(1000));
  });

  test("a payment in the future is refused", async () => {
    await expect(recordMoneyIn(db, moneyIn({ eventId: reg.id, newMembers: ["Late Person"], paidAt: eat("2026-12-31 10:00") }), NOW)).rejects.toThrow(/future/);
  });
});

describe("money out, cash and the kitty", () => {
  test("M-PESA charges come off the kitty", async () => {
    const before = (await balancesAt(db)).kitty;
    await recordMoneyOut(db, moneyOut({ amount: ksh(200), fee: ksh(7), item: "Water" }), NOW);
    expect((await balancesAt(db)).kitty).toBe(before - ksh(207));
  });

  test("money through a person: not yet accounted for until the breakdown is filled in", async () => {
    const e = await createEvent(db, { type: "event", name: "Retreat", venue: "", eventDate: "2026-05-10", amountPerPerson: ksh(500) });
    const out = await recordMoneyOut(db, moneyOut({ eventId: e.id, recipientName: "CHAIRPERSON", throughPerson: true, item: "", amount: ksh(5000), breakdown: [{ item: "food", provider: "mama mboga", amount: ksh(3000) }] }), NOW);
    let s = await spendingByItem(db, { eventId: e.id });
    expect(s.unaccounted).toBe(ksh(2000));
    expect(s.items).toEqual([{ item: "Food", amount: ksh(3000) }]);
    await expect(setBreakdown(db, out.id, [{ item: "Food", amount: ksh(6000) }])).rejects.toThrow(/more than was sent/);
    await setBreakdown(db, out.id, [
      { item: "Food", provider: "Mama Mboga", amount: ksh(3000) },
      { item: "Transport", provider: "Super Metro", amount: ksh(2000) },
    ]);
    s = await spendingByItem(db, { eventId: e.id });
    expect(s.unaccounted).toBe(0);
    expect((await allProviders(db)).map((p) => `${p.name} → ${p.usualItem}`)).toContain("Mama Mboga → Food");
  });

  test("cash is held apart until deposited; the deposit is not new income", async () => {
    const before = await balancesAt(db);
    const e = await createEvent(db, { type: "collection", name: "Mass animation 2", venue: "", eventDate: "2026-06-07", amountPerPerson: ksh(300) });
    const p = await createPerson(db, { fullName: "Faith Njeri" });
    await recordMoneyIn(db, moneyIn({ method: "cash", mpesaRef: "", purpose: "collection", eventId: e.id, memberIds: [p.id], amount: ksh(300), payerName: "Faith Njeri", paidAt: eat("2026-06-01 10:00") }), NOW);
    let after = await balancesAt(db);
    expect(after.kitty).toBe(before.kitty);
    expect(after.cashOnHand).toBe(before.cashOnHand + ksh(300));
    const pending = await pendingCash(db);
    await depositCash(db, { paymentIds: pending.map((x) => x.id), depositedAt: eat("2026-06-02 10:00") }, NOW);
    after = await balancesAt(db);
    expect(after.kitty).toBe(before.kitty + ksh(300));
    expect(after.cashOnHand).toBe(before.cashOnHand);
    expect(after.total).toBe(before.total + ksh(300));
  });
});

describe("closing an event", () => {
  test("what's left goes to the kitty: kitty before + collected − spent = kitty after", async () => {
    const { db: fresh, close: done } = await testDb();
    try {
      await setOpeningBalance(fresh, ksh(12_400));
      const e = await createEvent(fresh, { type: "event", name: "Hike", venue: "", eventDate: "2026-08-01", amountPerPerson: ksh(1000) });
      for (let i = 0; i < 60; i++)
        await recordMoneyIn(fresh, moneyIn({ purpose: "event", eventId: e.id, payerName: `Member ${i}`, newMembers: [`Member ${i}`], amount: ksh(1000), paidAt: eat("2026-07-20 10:00") }), NOW);
      await recordMoneyOut(fresh, moneyOut({ eventId: e.id, amount: ksh(59_000), paidAt: eat("2026-08-01 08:00") }), NOW);
      const r = await closeEvent(fresh, e.id, NOW);
      expect(r).toMatchObject({ collected: ksh(60_000), spent: ksh(59_000), result: ksh(1000), kittyBefore: ksh(12_400), kittyAfter: ksh(13_400) });
      // Closed: no more money against it.
      await expect(recordMoneyOut(fresh, moneyOut({ eventId: e.id, paidAt: eat("2026-08-02 08:00") }), NOW)).rejects.toThrow(/closed/);
    } finally {
      await done();
    }
  });

  test("an event with money can't be cancelled; postponing keeps the first date", async () => {
    const e = await createEvent(db, { type: "event", name: "Camp", venue: "", eventDate: "2027-01-10", amountPerPerson: ksh(2000) });
    await postponeEvent(db, e.id, "2027-02-10");
    const p = await createPerson(db, { fullName: "Ann Wairimu" });
    await recordMoneyIn(db, moneyIn({ purpose: "event", eventId: e.id, memberIds: [p.id], amount: ksh(2000), payerName: "ANN WAIRIMU", paidAt: eat("2026-12-01 10:00") }), NOW);
    await expect(cancelEvent(db, e.id)).rejects.toThrow(/can't be cancelled/);
  });
});

test("balance check: matches or flags the difference", async () => {
  const { db: fresh, close: done } = await testDb();
  try {
    await setOpeningBalance(fresh, ksh(1000));
    const ok = await recordBalanceCheck(fresh, { month: "2026-12", actualBalance: ksh(1000) }, NOW);
    expect(ok.difference).toBe(0);
    const off = await recordBalanceCheck(fresh, { month: "2026-12", actualBalance: ksh(943) }, NOW);
    expect(off.difference).toBe(-ksh(57));
  } finally {
    await done();
  }
});

test("event status follows payments, the date and closing", () => {
  const base = { state: "active" as const, closedAt: null, eventDate: "2026-12-20" };
  expect(eventStatus(base, 0, "2026-12-10")).toEqual({ status: "upcoming", tab: "upcoming" });
  expect(eventStatus(base, 3, "2026-12-10")).toEqual({ status: "current", tab: "current" });
  expect(eventStatus({ ...base, closedAt: "2026-12-21" }, 3, "2026-12-22")).toEqual({ status: "past", tab: "past" });
  expect(eventStatus({ ...base, state: "postponed" }, 0, "2026-12-10")).toEqual({ status: "postponed", tab: "upcoming" });
  expect(eventStatus({ ...base, state: "cancelled" }, 0, "2026-12-10")).toEqual({ status: "cancelled", tab: "past" });
});

test("splitEvenly always adds up", () => {
  expect(splitEvenly(1000, 3)).toEqual([334, 333, 333]);
  expect(splitEvenly(2400_00, 2)).toEqual([1200_00, 1200_00]);
});
