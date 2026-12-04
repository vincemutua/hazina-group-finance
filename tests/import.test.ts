// §10.1d: spreadsheet import. A check saves nothing; an import saves everything or nothing,
// and each row meets the same rules as the forms.

import { after, before, describe, test } from "node:test";
import assert from "node:assert/strict";
import Papa from "papaparse";
import { sql } from "drizzle-orm";
import { testDb } from "./db";
import { runImport } from "../lib/services/imports";
import { templateCsv, type ImportKind } from "../lib/import/templates";
import { createActivity } from "../lib/services/activities";
import type { SheetRow } from "../lib/import/read";
import type { Db } from "../db/client";

let db: Db;
let close: () => Promise<void>;
before(async () => {
  ({ db, close } = await testDb());
  await createActivity(
    db,
    { kind: "activity", name: "Team Building 2026", venue: null, activityDate: "2026-12-12", collectionStart: "2026-11-01", deadline: "2026-12-05", feePerMember: 50000, expectedHeadcount: 20, churchSupportAmount: 0, services: [] },
    new Date("2026-11-01T08:00:00+03:00"),
  );
});
after(() => close());

/** CSV text -> rows, the way readSheet does it. */
const rowsOf = (csv: string): SheetRow[] => {
  const [head, ...body] = Papa.parse<string[]>(csv.trim(), { skipEmptyLines: "greedy" }).data;
  return body.map((cells, i) => ({ line: i + 2, values: Object.fromEntries(head!.map((h, j) => [h.trim().toLowerCase(), (cells[j] ?? "").trim()])) }));
};
const count = async (table: string) => Number(((await db.execute(sql.raw(`SELECT count(*)::int AS n FROM ${table}`))) as unknown as { rows: { n: number }[] }).rows[0]!.n);
const importCsv = (kind: ImportKind, csv: string, save: boolean) => runImport(db, kind, rowsOf(csv), { save }, new Date("2026-12-04T12:00:00+03:00"));

describe("spreadsheet import", () => {
  test("the templates' own examples import cleanly, in order", async () => {
    for (const kind of ["members", "payers", "transactions"] as const) {
      const r = await importCsv(kind, templateCsv(kind), true);
      assert.deepEqual(r.results.filter((x) => x.error), [], `${kind}: ${JSON.stringify(r.results)}`);
      assert.equal(r.saved, true);
    }
    assert.equal(await count("members"), 2);
    assert.equal(await count("transactions"), 3); // payment, expense (its charge is 0, so no fee row), cash donation
  });

  test("checking a file saves nothing", async () => {
    const before = await count("members");
    const r = await importCsv("members", "full_name\nCarol Njeri\nDavid Kamau", false);
    assert.equal(r.errors, 0);
    assert.equal(r.saved, false);
    assert.equal(await count("members"), before);
  });

  test("one bad row stops the whole import, and every bad row is listed", async () => {
    const before = await count("transactions");
    const r = await importCsv(
      "transactions",
      [
        "date,time,direction,method,receipt,name,phone,amount,for,members,category,service,fee,note",
        "2026-11-10,09:00,in,mpesa,UK1AA11111,MARY NJERI,,500,Team Building 2026,Alice Wambui,,,,", // fine
        "2026-11-10,09:05,in,mpesa,,MARY NJERI,,500,,,,,,", // no receipt
        "2026-11-07,17:57,in,mpesa,UK7ND0U42T,JANE WANJIKU,0720000078,1000,,,,,,", // duplicate of the template row
        "2026-11-11,09:00,in,mpesa,UK1AA22222,JOHN,,500,Team Building 2026,Nobody Here,,,,", // unknown member
        "2026-11-11,09:00,in,mpesa,UK1AA33333,JOHN,,1000.01,Team Building 2026,Alice Wambui; Brian Otieno,,,,", // uneven split
        "31/02/2026,09:00,in,cash,,JOHN,,100,kitty,,donation,,,", // no such date
      ].join("\n"),
      true,
    );
    assert.equal(r.saved, false);
    assert.equal(await count("transactions"), before);
    const errors = Object.fromEntries(r.results.filter((x) => x.error).map((x) => [x.line, x.error!]));
    assert.deepEqual(Object.keys(errors).map(Number), [3, 4, 5, 6, 7]);
    assert.match(errors[3]!, /Enter the M-PESA receipt/);
    assert.match(errors[4]!, /Already recorded: UK7ND0U42T/);
    assert.match(errors[5]!, /Unknown member "Nobody Here"/);
    assert.match(errors[6]!, /doesn't split equally/);
    assert.match(errors[7]!, /isn't a valid date/);
  });

  test("the same receipt twice in one file is caught", async () => {
    const r = await importCsv(
      "transactions",
      "date,direction,method,receipt,name,amount\n2026-11-12,in,mpesa,UK2BB11111,ANN,300\n2026-11-12,in,mpesa,UK2BB11111,ANN,300",
      false,
    );
    assert.equal(r.results[0]!.error, undefined);
    assert.match(r.results[1]!.error!, /Already recorded/);
  });

  test("the wrong template is refused up front", async () => {
    await assert.rejects(importCsv("payers", "full_name\nCarol Njeri", false), /payers template: the payer_name, members columns are missing/);
  });

  test("imported entries are marked as spreadsheet imports", async () => {
    const rows = (await db.execute(sql.raw(`SELECT DISTINCT source FROM transactions`))) as unknown as { rows: { source: string }[] };
    assert.deepEqual(rows.rows.map((r) => r.source), ["csv_import"]);
  });
});
