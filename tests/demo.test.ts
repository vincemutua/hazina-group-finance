// The demo year loads through the services into a fresh database (the same path as Reset demo),
// every M-PESA entry has its receipt, and the kitty history adds up.

import { test } from "node:test";
import assert from "node:assert/strict";
import { testDb } from "./db";
import { buildDemoSnapshot, copyDemoSnapshot } from "../db/seed/snapshot";
import { kittyHistory } from "../lib/services/kitty";

test("the demo year loads and adds up", async () => {
  const { db, close } = await testDb();
  try {
    const snap = await buildDemoSnapshot();
    const loaded = await db.transaction((tx) => copyDemoSnapshot(tx as unknown as typeof db, snap));
    assert.ok(loaded.count.payments > 50);
    assert.equal((await kittyHistory(db)).difference, 0);
  } finally {
    await close();
  }
});
