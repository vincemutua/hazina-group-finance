"use server";

// Reset demo (requirements §10.3): replace every record with the demo scenario again.
// Development and demo sites only, and only while the books are demo data (lib/services/demo.ts).

import { refresh } from "next/cache";
import { getDb } from "@/db";
import { requireUser } from "@/lib/auth/session";
import { requireResettableDemo } from "@/lib/services/demo";
import { attempt, type Result } from "@/lib/services/result";

export async function resetDemo(): Promise<Result<{ members: number; activities: number }>> {
  await requireUser();
  const db = await getDb();
  const result = await attempt("resetDemo", async () => {
    await requireResettableDemo(db);
    // The scenario is loaded only here, on demand: no other page carries the demo data.
    const { loadDemo } = await import("@/db/seed/load");
    // One transaction: if anything fails, the books stay exactly as they were.
    const loaded = await db.transaction(async (tx) => {
      const t = tx as unknown as typeof db;
      await requireResettableDemo(t); // checked again inside, in case it changed meanwhile
      return loadDemo(t);
    });
    return { members: loaded.members, activities: loaded.activities };
  });
  if (result.ok) refresh();
  return result;
}
