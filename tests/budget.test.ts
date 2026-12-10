// §4.1: an activity's budget is a list of items, written as in a notebook. The budget total is
// worked out from them, items keep their identity when edited, and linked costs stay linked.

import { after, before, describe, test } from "node:test";
import assert from "node:assert/strict";
import { testDb, eat } from "./db";
import { activityStatus, createActivity, updateActivity, type ActivityInput } from "../lib/services/activities";
import { servicesOf } from "../lib/repositories/activities";
import { recordExpense } from "../lib/services/expenses";
import { budgetTotal, lineTotal, suggestFee, type ServiceLine } from "../lib/activities/fee";
import { budgetItemDetails } from "../lib/reports/words";
import { ServiceError } from "../lib/services/result";
import type { Db } from "../db/client";

let db: Db;
let close: () => Promise<void>;
before(async () => ({ db, close } = await testDb()));
after(() => close());

const KSH = (shillings: number) => shillings * 100;
const NOW = eat("2026-12-10 09:00");

/** A notebook breakdown for 35 people (invented figures). */
const festival: ServiceLine[] = [
  { name: "Transport", basis: "per_member", plannedAmount: KSH(800) },
  { name: "Lunch", basis: "per_member", plannedAmount: KSH(600) },
  { name: "Fog machine", basis: "total", plannedAmount: KSH(2_000) },
  { name: "Trainer's fee", basis: "total", plannedAmount: KSH(7_500) },
  { name: "Miscellaneous", basis: "total", plannedAmount: KSH(3_000) },
  { name: "Water", basis: "total", plannedAmount: KSH(980), note: "2 dozens" },
  { name: "Soda", basis: "total", plannedAmount: KSH(2_400), note: "3 crates" },
];

const input = (over: Partial<ActivityInput> = {}): ActivityInput => ({
  kind: "activity",
  name: "National Youth Festival",
  activityDate: "2027-01-23",
  collectionStart: "2026-12-14",
  deadline: "2027-01-16",
  expectedHeadcount: 35,
  services: festival,
  ...over,
});

describe("budget arithmetic", () => {
  test("the notebook example adds up to Ksh 64,880 and suggests Ksh 1,900 each", () => {
    assert.equal(lineTotal(festival[0]!, 35), KSH(28_000));
    assert.equal(budgetTotal(festival, 35), KSH(64_880));
    assert.equal(suggestFee({ services: festival, expectedHeadcount: 35 }), KSH(1_900));
  });

  test("church support comes off before sharing", () => {
    assert.equal(suggestFee({ services: festival, expectedHeadcount: 35, churchSupportAmount: KSH(10_000) }), KSH(1_600));
  });

  test("a per-person item can't be totalled without a headcount", () => {
    assert.equal(lineTotal(festival[0]!, null), null);
    assert.equal(budgetTotal(festival, null), null);
    assert.equal(budgetTotal(festival.filter((l) => l.basis === "total"), null), KSH(15_880));
  });

  test("items read like the notebook", () => {
    assert.equal(budgetItemDetails({ basis: "per_member", amount: KSH(800), headcount: 35, note: null }), "Ksh 800 per person × 35");
    assert.equal(budgetItemDetails({ basis: "total", amount: KSH(2_400), headcount: 35, note: "3 crates", supplier: "Kilele Distributors" }), "3 crates · Kilele Distributors");
  });
});

describe("saving a budget", () => {
  test("the activity shows the budget total and keeps items in the order entered", async () => {
    const { activityId, feePerMember } = await createActivity(db, input(), NOW);
    assert.equal(feePerMember, KSH(1_900));
    const s = (await activityStatus(db, activityId, NOW))!;
    assert.equal(s.plannedTotal, KSH(64_880));
    assert.deepEqual(
      s.budget.map((b) => b.name),
      festival.map((l) => l.name),
    );
    assert.equal(s.budget.find((b) => b.name === "Soda")?.note, "3 crates");
  });

  test("a per-person item needs the expected headcount", async () => {
    await assert.rejects(createActivity(db, input({ name: "No headcount", expectedHeadcount: null, feePerMember: KSH(500) }), NOW), (e: ServiceError) => e.field === "expectedHeadcount");
  });

  test("the same item twice is refused", async () => {
    const services = [...festival, { name: "soda", basis: "total" as const, plannedAmount: KSH(100) }];
    await assert.rejects(createActivity(db, input({ name: "Twice", services }), NOW), (e: ServiceError) => e.field === "services" && /twice/.test(e.message));
  });

  test("renaming or repricing an item keeps the costs linked to it", async () => {
    const { activityId } = await createActivity(db, input({ name: "Festival rename" }), NOW);
    const items = await servicesOf(db, activityId);
    const transport = items.find((i) => i.name === "Transport")!;
    await recordExpense(db, { channel: "cash", occurredAt: eat("2026-12-09 10:00"), payeeName: "Kilele Shuttles", amount: KSH(5_000), activityId, serviceId: transport.id }, NOW);

    const edited = items.map((i) => ({ id: i.id, name: i.id === transport.id ? "Bus hire" : i.name, basis: i.basis, plannedAmount: i.id === transport.id ? KSH(900) : i.plannedAmount, note: i.note }));
    await updateActivity(db, activityId, input({ name: "Festival rename", services: edited, feePerMember: KSH(1_900) }), NOW);

    const s = (await activityStatus(db, activityId, NOW))!;
    const bus = s.budget.find((b) => b.id === transport.id)!;
    assert.equal(bus.name, "Bus hire");
    assert.equal(bus.planned, KSH(900 * 35));
    assert.equal(bus.spent, KSH(5_000));
    assert.equal(s.unbudgetedSpent, 0);
  });

  test("an item with linked costs can't be removed; one without can", async () => {
    const { activityId } = await createActivity(db, input({ name: "Festival remove" }), NOW);
    const items = await servicesOf(db, activityId);
    const lunch = items.find((i) => i.name === "Lunch")!;
    await recordExpense(db, { channel: "cash", occurredAt: eat("2026-12-09 12:00"), payeeName: "Mama Wairimu Catering", amount: KSH(3_000), activityId, serviceId: lunch.id }, NOW);
    const keep = (drop: string) => items.filter((i) => i.name !== drop).map((i) => ({ id: i.id, name: i.name, basis: i.basis, plannedAmount: i.plannedAmount }));

    await assert.rejects(updateActivity(db, activityId, input({ name: "Festival remove", services: keep("Lunch"), feePerMember: KSH(1_900) }), NOW), (e: ServiceError) => /Lunch has costs linked/.test(e.message));

    await updateActivity(db, activityId, input({ name: "Festival remove", services: keep("Fog machine"), feePerMember: KSH(1_900) }), NOW);
    const names = (await servicesOf(db, activityId)).map((i) => i.name);
    assert.ok(!names.includes("Fog machine"));
    assert.ok(names.includes("Lunch"));
  });

  test("money sent for the activity as a whole is not linked to an item", async () => {
    const { activityId } = await createActivity(db, input({ name: "Festival lump sum" }), NOW);
    await recordExpense(db, { channel: "cash", occurredAt: eat("2026-12-09 15:00"), payeeName: "Organising secretary", amount: KSH(20_000), activityId }, NOW);
    const s = (await activityStatus(db, activityId, NOW))!;
    assert.equal(s.unbudgetedSpent, KSH(20_000));
    assert.equal(s.spent, KSH(20_000));
  });
});
