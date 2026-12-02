import "server-only";
import type { SQL } from "drizzle-orm";
import { connection } from "next/server";
import { getDb } from "@/db";
import { requireUser } from "@/lib/auth/session";

/**
 * Every read goes through here.
 * - requireUser(): no database access without the signed-in treasurer (redirects to /login).
 * - connection(): marks the render as request-time, so Cache Components never bakes
 *   database rows into the static shell at build.
 */
export async function readDb() {
  await connection();
  await requireUser();
  return getDb();
}

/** Run raw SQL and return rows, whichever driver is active (PGlite returns {rows}, postgres-js an array). */
export async function rows<T>(query: SQL): Promise<T[]> {
  const db = await readDb();
  const result = (await db.execute(query)) as unknown as { rows?: T[] } | T[];
  return Array.isArray(result) ? result : (result.rows ?? []);
}

/** Postgres returns bigint sums as strings; money is always integer cents. */
export const num = (v: unknown) => (v == null ? 0 : Number(v));

/** SQL fragment: a payment's calendar day in East Africa Time. */
export const EAT = "Africa/Nairobi";
