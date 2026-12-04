import { requireUser } from "@/lib/auth/session";
import { isImportKind, templateCsv } from "@/lib/import/templates";

/** A Hazina import template as CSV (opens in Excel): /api/import/template/members|payers|transactions */
export async function GET(_request: Request, { params }: RouteContext<"/api/import/template/[kind]">) {
  await requireUser();
  const { kind } = await params;
  if (!isImportKind(kind)) return new Response("Unknown template.", { status: 404 });
  // A byte-order mark so Excel reads the file as UTF-8.
  return new Response(`\uFEFF${templateCsv(kind)}`, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="hazina-${kind}-template.csv"`,
      "Cache-Control": "no-store",
    },
  });
}
