// Small settings kept in app_meta: the starting balance and the demo flag.

import { eq } from "drizzle-orm";
import type { Db } from "@/db/client";
import { appMeta } from "@/db/schema";
import { openingBalance } from "@/lib/repositories/totals";

async function setMeta(db: Db, key: string, value: string) {
  await db.insert(appMeta).values({ key, value }).onConflictDoUpdate({ target: appMeta.key, set: { value } });
}

export async function getMeta(db: Db, key: string) {
  const [row] = await db.select().from(appMeta).where(eq(appMeta.key, key));
  return row?.value ?? null;
}

export { openingBalance };

/** What was already on the line when the books started, so the kitty matches M-PESA from day one. */
export async function setOpeningBalance(db: Db, cents: number) {
  await setMeta(db, "opening_balance", String(Math.round(cents)));
}

/** The books hold the made-up demo scenario (§14), not real records. */
export async function isDemo(db: Db) {
  return (await getMeta(db, "demo")) === "true";
}

export async function markDemo(db: Db, on: boolean) {
  if (on) await setMeta(db, "demo", "true");
  else await db.delete(appMeta).where(eq(appMeta.key, "demo"));
}

/** Reset demo is offered only in development, or where HAZINA_DEMO=true is set (never by default in production). */
export function demoToolsAllowed() {
  return process.env.NODE_ENV !== "production" || process.env.HAZINA_DEMO === "true";
}
