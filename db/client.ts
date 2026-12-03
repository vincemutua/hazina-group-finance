// Database connection, shared by the app (via db/index.ts) and the CLI scripts.
//
//   DATABASE_URL set   -> Postgres (Supabase) through postgres-js
//   DATABASE_URL unset -> PGlite: real Postgres running in-process, stored in .data/pglite
//
// PGlite lets the whole app run locally with no account or install. It is single-process:
// stop `npm run dev` before running `npm run db:setup` against the same folder.

import type { PgDatabase, PgQueryResultHKT } from "drizzle-orm/pg-core";
import * as schema from "./schema";

export type Db = PgDatabase<PgQueryResultHKT, typeof schema>;

export const PGLITE_DIR = process.env.PGLITE_DIR ?? ".data/pglite";

export function usingPglite() {
  return !process.env.DATABASE_URL;
}

type Handle = { db: Db; close: () => Promise<void> };

const globalForDb = globalThis as unknown as { __hazinaDb?: Promise<Handle> };

async function open(): Promise<Handle> {
  if (process.env.DATABASE_URL) {
    const { drizzle } = await import("drizzle-orm/postgres-js");
    const postgres = (await import("postgres")).default;
    // Two Supabase poolers, two settings:
    //  - Transaction pooler (port 6543): use it on Vercel. Server connections are shared, so
    //    paused serverless instances can't use up the pool (the session pooler allows only 15
    //    clients, and idle Vercel instances held them all: EMAXCONNSESSION). It hangs if
    //    postgres-js pipelines several queries on one connection, which happens only when every
    //    connection is busy, so allow enough connections for a page's parallel reads.
    //  - Session pooler (port 5432): fine for local dev and the migrate/seed scripts. Keep it small.
    // DATABASE_POOL_MAX overrides either.
    const transactionPooler = new URL(process.env.DATABASE_URL).port === "6543";
    const client = postgres(process.env.DATABASE_URL, {
      prepare: false, // required by the transaction pooler; harmless on the session pooler
      max: Number(process.env.DATABASE_POOL_MAX) || (transactionPooler ? 30 : 5),
      idle_timeout: 20, // seconds: hand idle connections back to the pooler
      connect_timeout: 15,
    });
    return { db: drizzle(client, { schema }) as unknown as Db, close: () => client.end() };
  }
  // PGlite writes to disk, which a Vercel function can't do: fail with a clear message instead.
  if (process.env.VERCEL) throw new Error("DATABASE_URL is not set. Add it in Vercel → Settings → Environment Variables, then redeploy.");
  const { PGlite } = await import("@electric-sql/pglite");
  const { drizzle } = await import("drizzle-orm/pglite");
  const { mkdirSync } = await import("node:fs");
  mkdirSync(PGLITE_DIR, { recursive: true }); // PGlite does not create parent folders
  const client = new PGlite(PGLITE_DIR);
  return { db: drizzle(client, { schema }) as unknown as Db, close: () => client.close() };
}

/** Lazily opened, process-wide connection (survives dev hot reloads). */
export function getDb(): Promise<Db> {
  globalForDb.__hazinaDb ??= open();
  return globalForDb.__hazinaDb.then((h) => h.db);
}

export async function closeDb() {
  const h = await globalForDb.__hazinaDb;
  globalForDb.__hazinaDb = undefined;
  await h?.close();
}

export { schema };
