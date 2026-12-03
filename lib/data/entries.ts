import "server-only";
import { readDb } from "./sql";
import * as acts from "@/lib/repositories/activities";
import { listCategories } from "@/lib/repositories/reference";
import { KITTY_EXPENSE } from "@/lib/services/expenses";

/** What the Add entry form offers: open activities with their budget lines, and kitty categories. */
export async function getEntryOptions() {
  const db = await readDb(); // signed-in check + request time
  const [open, cats] = await Promise.all([acts.openActivities(db), listCategories(db)]);
  const activities = await Promise.all(
    open.map(async (a) => ({
      id: a.id,
      name: a.name,
      services: (await acts.servicesOf(db, a.id)).map((s) => ({ id: s.id, name: s.name })),
    })),
  );
  const kitty = cats
    .filter((c) => (KITTY_EXPENSE as readonly string[]).includes(c.slug))
    .map((c) => ({ slug: c.slug as (typeof KITTY_EXPENSE)[number], name: c.name }));
  return { activities, kitty };
}

export type EntryOptions = Awaited<ReturnType<typeof getEntryOptions>>;
