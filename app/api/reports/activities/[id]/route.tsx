import { getActivityReport } from "@/lib/data/reports";
import { badRequest, download, formatOf, notFound, slugify } from "@/lib/reports/download";
import { activityWorkbook } from "@/lib/reports/excel";
import { ActivityPdf, renderPdf } from "@/lib/reports/pdf";

/** An activity report as PDF or Excel: /api/reports/activities/3?format=pdf|xlsx */
export async function GET(request: Request, ctx: RouteContext<"/api/reports/activities/[id]">) {
  const format = formatOf(request);
  if (!format) return badRequest("Use format=pdf or format=xlsx.");
  const r = await getActivityReport(Number((await ctx.params).id)); // signed-in check inside
  if (!r) return notFound();
  const bytes = format === "pdf" ? await renderPdf(<ActivityPdf r={r} />) : await activityWorkbook(r);
  return download(bytes, format, `hazina-${slugify(r.status.activity.name)}-report`);
}
