// Accounts, categories and app metadata. Drizzle queries only: no business rules here.

import { eq, sql } from "drizzle-orm";
import type { Db } from "@/db/client";
import { accounts, appMeta, categories } from "@/db/schema";

export type AccountSlug = "wallet" | "cash";

export async function accountBySlug(db: Db, slug: AccountSlug) {
  const [row] = await db.select().from(accounts).where(eq(accounts.slug, slug));
  if (!row) throw new Error(`Account "${slug}" is missing. Run the migrations.`);
  return row;
}

export async function categoryMap(db: Db) {
  const rows = await db.select().from(categories);
  return new Map(rows.map((c) => [c.slug, c]));
}

export async function listCategories(db: Db) {
  return db.select().from(categories).orderBy(categories.sortOrder);
}

export async function getMeta(db: Db, key: string): Promise<string | null> {
  const [row] = await db.select({ value: appMeta.value }).from(appMeta).where(eq(appMeta.key, key));
  return row?.value ?? null;
}

export async function setMeta(db: Db, key: string, value: string) {
  await db
    .insert(appMeta)
    .values({ key, value })
    .onConflictDoUpdate({ target: appMeta.key, set: { value, updatedAt: new Date() } });
}

/**
 * Remove every record the treasurer (or the demo seed) created, keeping the reference data
 * (accounts, categories). Only for development and demo databases: see lib/services/demo.ts.
 */
export async function clearRecords(db: Db) {
  await db.execute(sql`
    TRUNCATE balance_checks, cash_deposits, allocations, transactions, statement_imports, activity_participants,
             activity_services, activities, payer_members, members, payers, payees, app_meta
    RESTART IDENTITY CASCADE`);
  await db.update(accounts).set({ openingBalance: 0, openingDate: null });
}
