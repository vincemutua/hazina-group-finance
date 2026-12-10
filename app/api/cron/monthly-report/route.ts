import { getDb } from "@/db/client";
import { eatMonth } from "@/lib/format";
import { isLastDayOfMonth, saveMonthlyReport } from "@/lib/reports/save";

/**
 * Vercel Cron (vercel.json) calls this at 20:00 in Nairobi on days 28–31; it saves the month's
 * report only on the last day. Vercel sends `Authorization: Bearer $CRON_SECRET`.
 * `?force=1` saves the current month now (for a manual run with the same secret).
 */
export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`) {
    return new Response("Unauthorized", { status: 401 });
  }
  const now = new Date();
  const force = new URL(request.url).searchParams.get("force") === "1";
  if (!force && !isLastDayOfMonth(now)) return Response.json({ saved: false, reason: "Not the last day of the month" });
  const sheet = await saveMonthlyReport(await getDb(), eatMonth(now), now);
  return Response.json({ saved: true, month: sheet.month, line: sheet.oneLine });
}
