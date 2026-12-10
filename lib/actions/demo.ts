"use server";

import { revalidatePath } from "next/cache";
import { getDb } from "@/db/client";
import { requireUser } from "@/lib/auth/session";
import { isDemo, demoToolsAllowed } from "@/lib/services/settings";
import type { Result } from "@/lib/services/errors";

/** Reset demo (§14): only while the books hold the demo, and never in production unless HAZINA_DEMO=true. */
export async function resetDemo(): Promise<Result<{ members: number }>> {
  await requireUser();
  const db = await getDb();
  if (!demoToolsAllowed() || !(await isDemo(db))) return { ok: false, error: "Reset demo isn't available here." };
  const { loadDemo } = await import("@/db/seed/load");
  const r = await loadDemo(db);
  revalidatePath("/", "layout");
  return { ok: true, data: { members: r.members } };
}
