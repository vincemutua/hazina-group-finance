// Demo seed (requirements §10.3). Loads the scenario in db/seed/data through the same services
// the app's forms use (recordPayment, recordExpense, closeActivity…), so every business rule
// is applied: allocations add up, fees are locked, surpluses go to the kitty. The scenario holds
// events only; every total printed below is calculated by the app.
//
//   npm run seed                 local PGlite database (DATABASE_URL unset)
//   SEED_ALLOW_REMOTE=1 npm run seed   a remote database (e.g. Supabase): replaces ALL its records
//
// The loading itself is in ./load.ts, run in memory and copied across by ./snapshot.ts (shared with the Reset demo action). Idempotent: it clears
// the records first (accounts and categories stay), all in one transaction.

import { config } from "dotenv";
config({ path: ".env.local" });

if (process.env.DATABASE_URL && process.env.SEED_ALLOW_REMOTE !== "1") {
  console.error(
    "DATABASE_URL points at a remote database. The seed replaces every record there.\n" +
      "Run it with SEED_ALLOW_REMOTE=1 if that's what you want, or unset DATABASE_URL to use local PGlite.",
  );
  process.exit(1);
}

const { closeDb, getDb } = await import("../client");
const { buildDemoSnapshot, copyDemoSnapshot } = await import("./snapshot");
const { activityStatus } = await import("../../lib/services/activities");
const { getKitty, kittyHistory } = await import("../../lib/services/kitty");

const db = await getDb();
// Built in memory, then copied in a few bulk inserts: fast even against a remote database.
const snapshot = await buildDemoSnapshot();
const loaded = await db.transaction((tx) => copyDemoSnapshot(tx as typeof db, snapshot));

// ---- Report: every figure below is calculated by the app's services.
const fmt = (c: number) => `Ksh ${(c / 100).toLocaleString("en-KE", { minimumFractionDigits: 0, maximumFractionDigits: 2 })}`;
const today = new Date("2026-12-03T09:00:00+03:00");
console.log(`Demo data loaded: ${loaded.members} members, ${loaded.guardians} guardians, ${loaded.activities} activities.`);
console.log(`  ${loaded.count.payments} payments (${loaded.count.unsorted} waiting in To sort), ${loaded.count.expenses} expenses, ${loaded.count.deposits} cash deposits.`);
for (const id of loaded.activityIds) {
  const s = (await activityStatus(db, id, today))!;
  const by = (st: string) => s.participants.filter((p) => p.standing === st).length;
  console.log(
    `  ${s.activity.name.padEnd(22)} ${s.phase.padEnd(13)} fee ${fmt(s.activity.feePerMember).padEnd(10)} ` +
      `collected ${fmt(s.collected).padEnd(12)} spent ${fmt(s.spent).padEnd(12)} ` +
      `paid ${by("paid")} late ${by("late")} partial ${by("partial")} not paid ${by("not_paid")}` +
      (s.activity.resultToKitty != null ? ` · to kitty ${fmt(s.activity.resultToKitty)}` : ""),
  );
}
const k = await getKitty(db);
console.log(`  Group wallet ${fmt(k.wallet)} + cash ${fmt(k.cashOnHand)} = ${fmt(k.total)}`);
console.log(`    = kitty ${fmt(k.kitty)} + held for activities ${fmt(k.held)} + not yet sorted ${fmt(k.notSorted)}`);
const history = await kittyHistory(db);
console.log(`  Kitty history: ${history.entries.length} entries, ending at ${fmt(history.entries[0]?.balance ?? 0)}.`);
if (history.difference !== 0) throw new Error(`The kitty history doesn't add up to the kitty: ${fmt(history.difference)} unexplained.`);

await closeDb();
