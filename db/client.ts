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
    // Use Supabase's *session* pooler (port 5432). The transaction pooler (6543) hangs when
    // postgres-js pipelines queries on one connection, which the dashboard's parallel reads do.
    // max: 5 keeps each server instance well inside the free plan's pooler connection limit.
    const client = postgres(process.env.DATABASE_URL, { prepare: false, max: 5 });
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
