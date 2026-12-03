// Demo data (requirements §10.3): clearly labelled, resettable, and never in production.

import type { Db } from "@/db/client";
import { clearRecords, getMeta, setMeta } from "@/lib/repositories/reference";
import { ServiceError } from "./result";

const DEMO_KEY = "demo_seeded_at";

/** Demo tools (seed, Reset demo) run in development, or where HAZINA_DEMO=true marks a demo deployment. */
export function demoToolsAllowed() {
  return process.env.NODE_ENV !== "production" || process.env.HAZINA_DEMO === "true";
}

/** Remove all records (keeps accounts and categories) before loading the demo scenario. */
export async function clearForDemo(db: Db) {
  if (!demoToolsAllowed()) throw new ServiceError("Demo data can't be loaded in production.");
  await clearRecords(db);
}

export async function markDemo(db: Db, at = new Date()) {
  await setMeta(db, DEMO_KEY, at.toISOString());
}

/** True when the records come from the demo scenario (shown as a "Demo data" badge). */
export async function isDemo(db: Db) {
  return (await getMeta(db, DEMO_KEY)) != null;
}

/**
 * Reset demo is offered only where demo tools are allowed AND the books are demo data, so it
 * can never wipe a group's real records.
 */
export async function canResetDemo(db: Db) {
  return demoToolsAllowed() && (await isDemo(db));
}

export async function requireResettableDemo(db: Db) {
  if (!demoToolsAllowed()) throw new ServiceError("Reset demo is switched off here. It works in development, or where HAZINA_DEMO=true marks a demo site.");
  if (!(await isDemo(db))) throw new ServiceError("These books aren't demo data, so they can't be reset.");
}
