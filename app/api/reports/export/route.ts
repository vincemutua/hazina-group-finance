import { readDb } from "@/lib/data/read";
import { eatMonth, formatWhen } from "@/lib/format";
import { fromRange, fromSheet } from "@/lib/reports/export-shape";
import { reportExcel } from "@/lib/reports/excel";
import { reportPdf } from "@/lib/reports/pdf";
import { buildMonthlySheet, buildRange } from "@/lib/reports/sheet";

/** /api/reports/export?month=2026-11&range=1|3|6|12&format=pdf|xlsx (signed in only). */
export async function GET(request: Request) {
  const db = await readDb();
  const q = new URL(request.url).searchParams;
  const month = /^\d{4}-\d{2}$/.test(q.get("month") ?? "") && q.get("month")! <= eatMonth() ? q.get("month")! : eatMonth();
  const range = [3, 6, 12].includes(Number(q.get("range"))) ? Number(q.get("range")) : 1;
  const format = q.get("format") === "xlsx" ? "xlsx" : "pdf";

  const report = range === 1 ? fromSheet(await buildMonthlySheet(db, month)) : fromRange(await buildRange(db, month, range));
  const name = `hazina-${range === 1 ? month : `${range}m-to-${month}`}`;
  const body = format === "pdf" ? await reportPdf(report, formatWhen(new Date())) : await reportExcel(report);
  return new Response(new Uint8Array(body), {
    headers: {
      "Content-Type": format === "pdf" ? "application/pdf" : "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="${name}.${format}"`,
      "Cache-Control": "private, no-store",
    },
  });
}
