"use server";

// Spreadsheet import (requirements §10.1d). Preview runs every row and rolls back; import runs
// them again and keeps them only if all are valid. The file is sent with each call.

import { refresh } from "next/cache";
import { getDb } from "@/db";
import { requireUser } from "@/lib/auth/session";
import { runImport, type ImportResult } from "@/lib/services/imports";
import { attempt, ServiceError, type Result } from "@/lib/services/result";
import { readSheet } from "./read";
import { isImportKind } from "./templates";

async function run(formData: FormData, save: boolean): Promise<Result<{ result: ImportResult }>> {
  await requireUser();
  const db = await getDb();
  return attempt(save ? "importSheet" : "previewSheet", async () => {
    const kind = formData.get("kind");
    const file = formData.get("file");
    if (!isImportKind(kind)) throw new ServiceError("Pick what the file holds.", "kind");
    if (!(file instanceof File) || !file.size) throw new ServiceError("Choose a file to upload.", "file");
    const rows = await readSheet(file);
    return { result: await runImport(db, kind, rows, { save }) };
  });
}

export async function previewImport(formData: FormData) {
  return run(formData, false);
}

export async function commitImport(formData: FormData) {
  const r = await run(formData, true);
  if (r.ok && r.result.saved) refresh();
  return r;
}
