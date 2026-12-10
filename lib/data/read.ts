import "server-only";
import { connection } from "next/server";
import { getDb } from "@/db/client";
import { requireUser } from "@/lib/auth/session";

/**
 * Every page read goes through here.
 * - requireUser(): no database access without the signed-in treasurer (redirects to /login).
 * - connection(): the render happens at request time, so no figures are baked in at build.
 */
export async function readDb() {
  await connection();
  await requireUser();
  return getDb();
}
