// §10.1b: the M-PESA receipt is required for every M-PESA entry, and a duplicate is refused
// with the entry that's already there.

import { after, before, describe, test } from "node:test";
import assert from "node:assert/strict";
import { testDb, eat } from "./db";
import { recordPayment } from "../lib/services/payments";
import { recordExpense } from "../lib/services/expenses";
import { ServiceError } from "../lib/services/result";
import type { Db } from "../db/client";

let db: Db;
let close: () => Promise<void>;
before(async () => ({ db, close } = await testDb()));
after(() => close());

const salome = { source: "mpesa" as const, occurredAt: eat("2026-11-07 17:57"), payerName: "SALOME MUTUKU", phone: "0720000078", amount: 100000 };

describe("receipt numbers", () => {
  test("an M-PESA payment without a receipt is refused", async () => {
    await assert.rejects(recordPayment(db, { ...salome, receipt: null }), (e: ServiceError) => e.field === "receipt" && /Enter the M-PESA receipt/.test(e.message));
  });

  test("a cash payment needs no receipt", async () => {
    const r = await recordPayment(db, { ...salome, source: "cash", receipt: null });
    assert.ok(r.transactionId);
  });

  test("a church bank transfer needs a receipt", async () => {
    await assert.rejects(
      recordPayment(db, { ...salome, source: "bank", payerName: "ST JOSEPH PARISH", receipt: null, lines: [{ kittyCategory: "church-support", amount: 100000 }] }),
      (e: ServiceError) => e.field === "receipt",
    );
  });

  test("a duplicate is refused and the existing entry is described", async () => {
    await recordPayment(db, { ...salome, receipt: "UK7ND0U42T" });
    await assert.rejects(recordPayment(db, { ...salome, receipt: "uk7nd0u42t" }), (e: ServiceError) => {
      assert.match(e.message, /Already recorded: UK7ND0U42T, Ksh 1,000 from SALOME MUTUKU on 7 Nov 2026/);
      assert.match(e.message, /waiting in To sort/);
      return true;
    });
  });

  test("an M-PESA expense without a receipt is refused; a cash expense is fine", async () => {
    const base = { occurredAt: eat("2026-11-08 10:00"), payeeName: "NAIVAS", amount: 50000, kittyCategory: "supplies" as const };
    await assert.rejects(recordExpense(db, { ...base, channel: "buy_goods", receipt: null }), (e: ServiceError) => e.field === "receipt");
    const r = await recordExpense(db, { ...base, channel: "cash", receipt: null });
    assert.ok(r.transactionId);
  });

  test("the database itself refuses an M-PESA row with no receipt", async () => {
    const { transactions, accounts } = await import("../db/schema");
    const [wallet] = await db.select().from(accounts);
    await assert.rejects(
      db.insert(transactions).values({ accountId: wallet!.id, wallet: "mpesa", occurredAt: new Date(), direction: "in", amount: 100, type: "payment_in" }),
    );
  });

  test("entries remember how they were entered", async () => {
    const { transactions } = await import("../db/schema");
    const { eq } = await import("drizzle-orm");
    const r = await recordPayment(db, { ...salome, receipt: "UK7ND0U42X", entrySource: "sms_paste" });
    const [row] = await db.select({ source: transactions.source }).from(transactions).where(eq(transactions.id, r.transactionId));
    assert.equal(row!.source, "sms_paste");
  });
});
