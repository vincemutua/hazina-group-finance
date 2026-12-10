// Members, patrons and matrons (requirements §7).

import { asc, eq } from "drizzle-orm";
import type { Db } from "@/db/client";
import { people } from "@/db/schema";
import { normalizeName, titleCase } from "@/lib/names";
import type { Role } from "@/lib/validation/schemas";
import { ServiceError } from "./errors";

/** "  mary  w. njeri " → "Mary W Njeri" (from M-PESA's upper case too). */
export const tidyName = (name: string) => titleCase(name.trim());

export async function createPerson(db: Db, input: { fullName: string; role?: Role; phoneMasked?: string | null; memberSince?: string | null }) {
  const fullName = tidyName(input.fullName);
  if (fullName.length < 2) throw new ServiceError("Enter the full name.", "fullName");
  const [row] = await db
    .insert(people)
    .values({ fullName, nameKey: normalizeName(fullName), role: input.role ?? "member", phoneMasked: input.phoneMasked || null, memberSince: input.memberSince ?? null })
    .returning();
  return row!;
}

export async function updatePerson(db: Db, id: number, input: { fullName: string; role: Role; phoneMasked?: string | null }) {
  const fullName = tidyName(input.fullName);
  const [row] = await db
    .update(people)
    .set({ fullName, nameKey: normalizeName(fullName), role: input.role, phoneMasked: input.phoneMasked || null })
    .where(eq(people.id, id))
    .returning();
  if (!row) throw new ServiceError("That person no longer exists.");
  return row;
}

/** People whose name matches an M-PESA name ("BRIAN OTIENO" → Brian Otieno), best first. */
export async function findByName(db: Db, name: string) {
  const key = normalizeName(name);
  if (!key) return [];
  return db.select().from(people).where(eq(people.nameKey, key)).orderBy(asc(people.id));
}

export async function allPeople(db: Db) {
  return db.select().from(people).orderBy(asc(people.fullName));
}
