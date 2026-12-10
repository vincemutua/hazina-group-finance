// npm run seed: migrate, then fill the books with the demo scenario (requirements v4 §14).
//
// Replaces every record. It runs against the local database (PGlite in .data/) only: with a
// DATABASE_URL set (Supabase), it refuses unless HAZINA_SEED_REMOTE=yes is set as well, so the
// real books can't be wiped by accident. Run it locally as:  DATABASE_URL= npm run seed

import { config } from "dotenv";
config({ path: ".env.local" });

const { closeDb, getDb, usingPglite, PGLITE_DIR } = await import("../client");

if (!usingPglite() && process.env.HAZINA_SEED_REMOTE !== "yes") {
  console.error(
    "Refusing to seed: DATABASE_URL points at a real database, and seeding replaces every record.\n" +
      "Seed the local database instead:  DATABASE_URL= npm run seed",
  );
  process.exit(1);
}

const db = await getDb();
const { migrate } = await import(usingPglite() ? "drizzle-orm/pglite/migrator" : "drizzle-orm/postgres-js/migrator");
await migrate(db as never, { migrationsFolder: "db/migrations" });

const { loadDemo } = await import("./load");
const started = Date.now();
const r = await loadDemo(db);
const { balancesAt } = await import("../../lib/repositories/totals");
const b = await balancesAt(db);
const ksh = (c: number) => `Ksh ${(c / 100).toLocaleString("en-KE", { minimumFractionDigits: 2 })}`;
console.log(`Demo loaded in ${((Date.now() - started) / 1000).toFixed(1)}s${usingPglite() ? ` into PGlite (${PGLITE_DIR})` : ""}: ${r.members} members, ${r.patrons} patrons and matrons.`);
console.log(`Kitty ${ksh(b.kitty)} · cash on hand ${ksh(b.cashOnHand)}`);
await closeDb();
