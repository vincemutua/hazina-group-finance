import { getHandoverReport } from "@/lib/data/reports";
import { badRequest, download, formatOf } from "@/lib/reports/download";
import { handoverWorkbook } from "@/lib/reports/excel";
import { HandoverPdf, renderPdf } from "@/lib/reports/pdf";

/** The handover report as PDF or Excel: /api/reports/handover?format=pdf|xlsx */
export async function GET(request: Request) {
  const format = formatOf(request);
  if (!format) return badRequest("Use format=pdf or format=xlsx.");
  const r = await getHandoverReport(); // signed-in check inside
  const bytes = format === "pdf" ? await renderPdf(<HandoverPdf r={r} />) : await handoverWorkbook(r);
  return download(bytes, format, `hazina-handover-${r.preparedOn}`);
}
