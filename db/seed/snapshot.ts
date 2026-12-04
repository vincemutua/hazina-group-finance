// Loading the demo quickly (requirements §10.3). loadDemo replays the demo year through the
// services, which is about 1,800 small queries. Against a remote database each one waits a
// network round trip (≈0.2 s from Nairobi to Supabase in Frankfurt: 5–6 minutes in all). So the
// year is replayed into an in-memory Postgres (PGlite), through the same services and the same
// migrations, and the finished tables are copied across in a few bulk inserts.
//
// Shared by `npm run seed` and the Reset demo action. Build the snapshot first, then copy it
// inside one transaction on the real database, so a failure changes nothing.

import path from "node:path";
import { eq, getTableColumns, getTableName, is, sql } from "drizzle-orm";
import { PgTable } from "drizzle-orm/pg-core";
import type { Db } from "../client";
import * as schema from "../schema";
import { loadDemo } from "./load";
import { clearForDemo } from "../../lib/services/demo";

const { accounts, categories, allocations, statementImports, transactions } = schema;

/** Every table the demo fills, parents before children. Accounts and categories are reference data: kept, not copied. */
const RECORD_TABLES: PgTable[] = [
  schema.payers,
  schema.members,
  schema.payerMembers,
  schema.payees,
  schema.activities,
  schema.activityServices,
  schema.activityParticipants,
  statementImports,
  transactions,
  allocations,
  schema.cashDeposits,
  schema.balanceChecks,
  schema.appMeta,
];

type Row = Record<string, unknown>;
type Reference = { id: number; slug: string };

export type DemoSnapshot = {
  result: Awaited<ReturnType<typeof loadDemo>>;
  accounts: (Reference & { openingBalance: number; openingDate: string | null })[];
  categories: Reference[];
  rows: Map<PgTable, Row[]>;
};

/** Replay the demo year into a throwaway in-memory database and read back every record. */
export async function buildDemoSnapshot(): Promise<DemoSnapshot> {
  // A new table must be added to RECORD_TABLES, or Reset demo would leave it out.
  const missing = (Object.values(schema) as unknown[])
    .filter((v): v is PgTable => is(v, PgTable))
    .filter((t) => t !== accounts && t !== categories && !RECORD_TABLES.includes(t));
  if (missing.length) throw new Error(`Demo snapshot: add ${missing.map(getTableName).join(", ")} to RECORD_TABLES.`);

  const { PGlite } = await import("@electric-sql/pglite");
  const { drizzle } = await import("drizzle-orm/pglite");
  const { migrate } = await import("drizzle-orm/pglite/migrator");
  const client = new PGlite(); // in memory
  try {
    const mem = drizzle(client, { schema }) as unknown as Db;
    await migrate(mem as never, { migrationsFolder: path.join(process.cwd(), "db/migrations") });
    const result = await mem.transaction((tx) => loadDemo(tx as unknown as Db));
    const rows = new Map<PgTable, Row[]>();
    for (const t of RECORD_TABLES) rows.set(t, await mem.select().from(t));
    return {
      result,
      accounts: await mem
        .select({ id: accounts.id, slug: accounts.slug, openingBalance: accounts.openingBalance, openingDate: accounts.openingDate })
        .from(accounts),
      categories: await mem.select({ id: categories.id, slug: categories.slug }).from(categories),
      rows,
    };
  } finally {
    await client.close();
  }
}

/** Replace every record in `db` with the snapshot. Run it inside a transaction. */
export async function copyDemoSnapshot(db: Db, snap: DemoSnapshot) {
  await clearForDemo(db);

  // Reference data lives in both databases; match it by slug in case the ids differ.
  const idMap = (from: Reference[], to: Reference[], what: string) => {
    const bySlug = new Map(to.map((r) => [r.slug, r.id]));
    const map = new Map<number, number>();
    for (const r of from) {
      const id = bySlug.get(r.slug);
      if (id == null) throw new Error(`Demo snapshot: this database has no ${what} "${r.slug}". Run the migrations.`);
      map.set(r.id, id);
    }
    return (id: unknown) => (id == null ? id : map.get(id as number));
  };
  const accountId = idMap(snap.accounts, await db.select({ id: accounts.id, slug: accounts.slug }).from(accounts), "account");
  const categoryId = idMap(snap.categories, await db.select({ id: categories.id, slug: categories.slug }).from(categories), "category");

  for (const a of snap.accounts)
    if (a.openingBalance || a.openingDate)
      await db.update(accounts).set({ openingBalance: a.openingBalance, openingDate: a.openingDate }).where(eq(accounts.slug, a.slug));

  for (const t of RECORD_TABLES) {
    let rows = snap.rows.get(t) ?? [];
    if (t === transactions || t === statementImports || t === schema.balanceChecks) rows = rows.map((r) => ({ ...r, accountId: accountId(r.accountId) }));
    if (t === allocations) rows = rows.map((r) => ({ ...r, categoryId: categoryId(r.categoryId) }));
    for (let i = 0; i < rows.length; i += 500) await db.insert(t).values(rows.slice(i, i + 500) as never);
  }

  // Ids were copied as they are: move each id sequence past them, in one statement.
  const serial = RECORD_TABLES.filter((t) => "id" in getTableColumns(t)).map(getTableName);
  await db.execute(
    sql.raw(`SELECT ${serial.map((n) => `setval(pg_get_serial_sequence('"${n}"', 'id'), COALESCE((SELECT MAX(id) FROM "${n}"), 0) + 1, false)`).join(", ")}`),
  );
  return snap.result;
}
