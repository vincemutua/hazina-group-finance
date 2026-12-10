import "server-only";
import { revalidatePath } from "next/cache";
import type { z } from "zod";
import type { Db } from "@/db/client";
import { getDb } from "@/db/client";
import { requireUser } from "@/lib/auth/session";
import { ServiceError, type Result } from "@/lib/services/errors";

/**
 * The shape of every server action: signed-in check, the same zod rules the form used, the
 * service call, then refresh the pages. A rule the treasurer can fix comes back as a message
 * for the form; anything else is a bug and throws.
 */
export async function runAction<S extends z.ZodType, T>(schema: S, input: unknown, fn: (db: Db, values: z.output<S>) => Promise<T>): Promise<Result<T>> {
  await requireUser();
  const parsed = schema.safeParse(input);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    return { ok: false, error: issue?.message ?? "Check the form.", field: issue?.path.join(".") };
  }
  try {
    const data = await fn(await getDb(), parsed.data);
    revalidatePath("/", "layout");
    return { ok: true, data };
  } catch (e) {
    if (e instanceof ServiceError) return { ok: false, error: e.message, field: e.field };
    throw e;
  }
}
