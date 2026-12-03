import { getMonthlyReport } from "@/lib/data/reports";
import { badRequest, download, formatOf, notFound } from "@/lib/reports/download";
import { monthlyWorkbook } from "@/lib/reports/excel";
import { MonthlyPdf, renderPdf } from "@/lib/reports/pdf";

/** The monthly report as PDF or Excel: /api/reports/monthly/2026-11?format=pdf|xlsx */
export async function GET(request: Request, ctx: RouteContext<"/api/reports/monthly/[month]">) {
  const format = formatOf(request);
  if (!format) return badRequest("Use format=pdf or format=xlsx.");
  const { month } = await ctx.params;
  const r = await getMonthlyReport(month); // signed-in check inside
  if (!r) return notFound();
  const bytes = format === "pdf" ? await renderPdf(<MonthlyPdf r={r} />) : await monthlyWorkbook(r);
  return download(bytes, format, `hazina-monthly-report-${r.month}`);
}
