// A fresh in-memory Postgres (PGlite) with every migration applied, for service tests.
// No network and no files: each test file gets its own empty books.

import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import type { Db } from "../db/client";
import * as schema from "../db/schema";

export async function testDb() {
  const client = new PGlite();
  const db = drizzle(client, { schema }) as unknown as Db;
  await migrate(db as never, { migrationsFolder: "db/migrations" });
  return { db, close: () => client.close() };
}

/** "2026-11-07 17:57" in East Africa Time. */
export const eat = (at: string) => new Date(`${at.replace(" ", "T")}:00+03:00`);
