// §10.1c: the monthly balance check compares the real balance with Hazina's own figure.

import { after, before, describe, test } from "node:test";
import assert from "node:assert/strict";
import { testDb, eat } from "./db";
import { recordPayment } from "../lib/services/payments";
import { recordExpense } from "../lib/services/expenses";
import { balanceChecks, explainBalanceCheck, monthBalance, recordBalanceCheck } from "../lib/services/balance";
import type { Db } from "../db/client";

let db: Db;
let close: () => Promise<void>;
before(async () => {
  ({ db, close } = await testDb());
  await recordPayment(db, { source: "mpesa", occurredAt: eat("2026-11-07 17:57"), receipt: "UK7ND0U42T", payerName: "SALOME MUTUKU", amount: 100000 });
  await recordExpense(db, { channel: "buy_goods", occurredAt: eat("2026-11-20 10:00"), receipt: "UK8AB12345", payeeName: "NAIVAS", amount: 40000, fee: 0, kittyCategory: "supplies" });
});
after(() => close());

const nov = { from: eat("2026-11-01 00:00"), to: eat("2026-12-01 00:00") };

describe("balance check", () => {
  test("a matching balance is Balanced", async () => {
    const r = await recordBalanceCheck(db, { account: "wallet", checkedAt: eat("2026-11-20 10:00"), actualBalance: 60000 });
    assert.equal(r.difference, 0);
    assert.equal(r.message, null);
  });

  test("the balance counts everything recorded up to that minute", async () => {
    const r = await recordBalanceCheck(db, { account: "wallet", checkedAt: eat("2026-11-07 17:57"), actualBalance: 100000 });
    assert.equal(r.difference, 0);
  });

  test("a lower real balance is flagged as short, with a hint", async () => {
    const r = await recordBalanceCheck(db, { account: "wallet", checkedAt: eat("2026-11-30 21:00"), actualBalance: 59943 });
    assert.equal(r.difference, -57);
    assert.match(r.message!, /^Ksh 0\.57 short/);
    const month = await monthBalance(db, nov);
    assert.equal(month.balanced, false);
    assert.equal(month.wallet!.status, "difference");
  });

  test("recording the missing entry clears the difference", async () => {
    await recordExpense(db, { channel: "send_money", occurredAt: eat("2026-11-25 09:00"), receipt: "UK9CD12345", payeeName: "AGENT", amount: 57, kittyCategory: "other-expense" });
    const month = await monthBalance(db, nov);
    assert.equal(month.wallet!.status, "balanced");
    assert.equal(month.balanced, true);
  });

  test("a difference can be explained instead", async () => {
    const r = await recordBalanceCheck(db, { account: "cash", checkedAt: eat("2026-11-30 21:00"), actualBalance: 5000 });
    assert.ok(r.difference > 0);
    await explainBalanceCheck(db, r.id, "Offering envelope not yet recorded");
    const [cash] = (await balanceChecks(db, nov)).filter((c) => c.account === "cash");
    assert.equal(cash!.status, "explained");
    assert.equal((await monthBalance(db, nov)).balanced, true);
  });

  test("a month with no check isn't Balanced", async () => {
    const oct = await monthBalance(db, { from: eat("2026-10-01 00:00"), to: eat("2026-11-01 00:00") });
    assert.equal(oct.wallet, null);
    assert.equal(oct.balanced, false);
  });

  test("a future time or a negative balance is refused", async () => {
    await assert.rejects(recordBalanceCheck(db, { account: "wallet", checkedAt: new Date(Date.now() + 3_600_000), actualBalance: 1 }));
    await assert.rejects(recordBalanceCheck(db, { account: "wallet", checkedAt: eat("2026-11-30 21:00"), actualBalance: -1 }));
  });
});
