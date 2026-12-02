import "server-only";
import { sql } from "drizzle-orm";
import { connection } from "next/server";
import { EAT, num, rows } from "./sql";
import { addDays, eatDate, eatMidnight, monthLabels, monthStart, mondayOf } from "./time";
import { formatCalendarDay, formatDateTimeEAT } from "@/lib/format";

/** Payments that are one leg of an internal transfer: never counted as income or spending. */
const NOT_TRANSFER = sql`p.id NOT IN (SELECT from_payment_id FROM transfers UNION SELECT to_payment_id FROM transfers)`;
const eatDay = sql`(p.occurred_at AT TIME ZONE ${EAT})::date`;
const eatMonth = sql`to_char(p.occurred_at AT TIME ZONE ${EAT}, 'YYYY-MM')`;

export type DashboardData = Awaited<ReturnType<typeof getDashboardData>>;

export async function getDashboardData() {
  // Request-time render: the clock is read after connection(), never during prerender.
  await connection();
  const today = eatDate(new Date());
  const from30 = eatMidnight(addDays(today, -29));
  const from60 = eatMidnight(addDays(today, -59));
  const sixMonthsStart = monthStart(today, -5);

  const [
    balances,
    dailyNet,
    monthly,
    incomeRows,
    rolling,
    spendRows,
    tillToday,
    tillDays,
    activityRows,
    recent,
    unsorted,
  ] = await Promise.all([
    rows<{ slug: string; name: string; detail: string | null; balance: string }>(sql`
      SELECT a.slug, a.name, a.detail,
             a.opening_balance + COALESCE(SUM(CASE WHEN p.direction = 'in' THEN p.amount ELSE -p.amount END), 0) AS balance
      FROM accounts a LEFT JOIN payments p ON p.account_id = a.id
      GROUP BY a.id ORDER BY a.id`),

    // Net movement per day on Till + General for the last 30 days, to walk the balance back.
    rows<{ day: string; net: string }>(sql`
      SELECT ${eatDay}::text AS day, SUM(CASE WHEN p.direction = 'in' THEN p.amount ELSE -p.amount END) AS net
      FROM payments p JOIN accounts a ON a.id = p.account_id
      WHERE a.slug IN ('till', 'general') AND p.occurred_at >= ${from30.toISOString()}
      GROUP BY 1`),

    rows<{ month: string; money_in: string; money_out: string }>(sql`
      SELECT ${eatMonth} AS month,
             SUM(CASE WHEN p.direction = 'in' THEN p.amount ELSE 0 END) AS money_in,
             SUM(CASE WHEN p.direction = 'out' THEN p.amount ELSE 0 END) AS money_out
      FROM payments p
      WHERE ${NOT_TRANSFER} AND p.occurred_at >= ${eatMidnight(sixMonthsStart).toISOString()}
      GROUP BY 1 ORDER BY 1`),

    // Income by source: sorted money by its allocation's category; unsorted money as its own bucket.
    rows<{ month: string; source: string; amount: string }>(sql`
      SELECT ${eatMonth} AS month, COALESCE(c.slug, 'unsorted') AS source, SUM(COALESCE(x.amount, p.amount)) AS amount
      FROM payments p
      LEFT JOIN allocations x ON x.payment_id = p.id
      LEFT JOIN categories c ON c.id = x.category_id
      WHERE p.direction = 'in' AND ${NOT_TRANSFER} AND p.occurred_at >= ${eatMidnight(sixMonthsStart).toISOString()}
      GROUP BY 1, 2`),

    rows<{ period: string; money_in: string; money_out: string }>(sql`
      SELECT CASE WHEN p.occurred_at >= ${from30.toISOString()} THEN 'current' ELSE 'previous' END AS period,
             SUM(CASE WHEN p.direction = 'in' THEN p.amount ELSE 0 END) AS money_in,
             SUM(CASE WHEN p.direction = 'out' THEN p.amount ELSE 0 END) AS money_out
      FROM payments p
      WHERE ${NOT_TRANSFER} AND p.occurred_at >= ${from60.toISOString()}
      GROUP BY 1`),

    rows<{ slug: string; name: string; period: string; amount: string }>(sql`
      SELECT c.slug, c.name,
             CASE WHEN p.occurred_at >= ${from30.toISOString()} THEN 'current' ELSE 'previous' END AS period,
             SUM(x.amount) AS amount
      FROM payments p
      JOIN allocations x ON x.payment_id = p.id
      JOIN categories c ON c.id = x.category_id
      WHERE p.direction = 'out' AND c.kind = 'expense' AND p.occurred_at >= ${from60.toISOString()}
      GROUP BY 1, 2, 3`),

    rows<{ day: string; amount: string; n: string }>(sql`
      SELECT ${eatDay}::text AS day, SUM(p.amount) AS amount, COUNT(*) AS n
      FROM payments p JOIN accounts a ON a.id = p.account_id
      WHERE a.slug = 'till' AND p.direction = 'in'
        AND ${eatDay} IN (${today}::date, ${addDays(today, -7)}::date)
      GROUP BY 1`),

    rows<{ day: string; amount: string; n: string }>(sql`
      SELECT ${eatDay}::text AS day, SUM(p.amount) AS amount, COUNT(*) AS n
      FROM payments p JOIN accounts a ON a.id = p.account_id
      WHERE a.slug = 'till' AND p.direction = 'in'
        AND p.occurred_at >= ${eatMidnight(addDays(mondayOf(today), -35)).toISOString()}
      GROUP BY 1`),

    rows<{ id: number; name: string; fee: string | null; end_date: string; collected: string; members_paid: string; fully_paid: string }>(sql`
      SELECT a.id, a.name, a.fee_per_member AS fee, a.end_date::text,
             COALESCE(SUM(m.paid), 0) AS collected,
             COUNT(m.member_id) AS members_paid,
             COUNT(m.member_id) FILTER (WHERE a.fee_per_member IS NOT NULL AND m.paid >= a.fee_per_member) AS fully_paid
      FROM activities a
      LEFT JOIN (
        SELECT activity_id, member_id, SUM(amount) AS paid FROM allocations
        WHERE activity_id IS NOT NULL AND member_id IS NOT NULL GROUP BY 1, 2
      ) m ON m.activity_id = a.id
      WHERE a.status = 'open'
      GROUP BY a.id ORDER BY a.end_date`),

    // Recent transactions, leaving out individual Till sales (they are summarised elsewhere).
    rows<{
      id: number; receipt: string; occurred_at: Date | string; direction: "in" | "out"; amount: string;
      sender_name: string | null; account: string; status: "sorted" | "unsorted"; category: string | null;
      categories: string; is_transfer: boolean;
    }>(sql`
      SELECT p.id, p.mpesa_receipt AS receipt, p.occurred_at, p.direction, p.amount, p.sender_name,
             a.name AS account, p.status,
             MIN(c.name) AS category, COUNT(DISTINCT c.id) AS categories,
             BOOL_OR(c.kind = 'transfer') AS is_transfer
      FROM payments p
      JOIN accounts a ON a.id = p.account_id
      LEFT JOIN allocations x ON x.payment_id = p.id
      LEFT JOIN categories c ON c.id = x.category_id
      WHERE NOT (a.slug = 'till' AND p.direction = 'in')
      GROUP BY p.id, a.name
      ORDER BY p.occurred_at DESC, p.id DESC
      LIMIT 14`),

    rows<{ id: number; sender_name: string | null; amount: string; occurred_at: Date | string }>(sql`
      SELECT p.id, p.sender_name, p.amount, p.occurred_at
      FROM payments p WHERE p.status = 'unsorted'
      ORDER BY p.occurred_at DESC LIMIT 12`),
  ]);

  // ---- Balances and the 30-day group-funds series (walked back from today's total)
  const bySlug = Object.fromEntries(balances.map((b) => [b.slug, { ...b, balance: num(b.balance) }]));
  const groupFunds = (bySlug.till?.balance ?? 0) + (bySlug.general?.balance ?? 0);
  const netByDay = new Map(dailyNet.map((d) => [d.day, num(d.net)]));
  const series: { label: string; balance: number }[] = [];
  let closing = groupFunds;
  for (let i = 0; i < 30; i++) {
    const day = addDays(today, -i);
    series.unshift({ label: formatCalendarDay(day), balance: closing });
    closing -= netByDay.get(day) ?? 0;
  }

  // ---- Six months of cash flow and income by source (current month marked "to date")
  const months = Array.from({ length: 6 }, (_, i) => monthStart(today, i - 5).slice(0, 7));
  const thisMonth = months[5]!;
  const label = (ym: string) => {
    const l = monthLabels(ym);
    return ym === thisMonth ? { month: `${l.short}*`, label: `${l.long} (to date)` } : { month: l.short, label: l.long };
  };
  const cashFlow = months.map((ym) => {
    const m = monthly.find((r) => r.month === ym);
    return { ...label(ym), in: num(m?.money_in), out: num(m?.money_out) };
  });
  const incomeBySource = months.map((ym) => {
    const get = (...slugs: string[]) =>
      incomeRows.filter((r) => r.month === ym && slugs.includes(r.source)).reduce((t, r) => t + num(r.amount), 0);
    return {
      ...label(ym),
      sales: get("sales"),
      registrations: get("registration"),
      activities: get("activity"),
      contributions: get("contribution", "donation"),
      unsorted: get("unsorted"),
    };
  });

  // ---- Rolling 30-day totals
  const cur = rolling.find((r) => r.period === "current");
  const prev = rolling.find((r) => r.period === "previous");
  const flows = {
    in: { current: num(cur?.money_in), previous: num(prev?.money_in) },
    out: { current: num(cur?.money_out), previous: num(prev?.money_out) },
  };

  const spendKeys = [...new Set(spendRows.map((r) => r.slug))];
  const spending = spendKeys.map((slug) => {
    const get = (period: string) => num(spendRows.find((r) => r.slug === slug && r.period === period)?.amount);
    return { key: slug, label: spendRows.find((r) => r.slug === slug)!.name, amount: get("current"), lastMonth: get("previous") };
  }).filter((c) => c.amount > 0 || c.lastMonth > 0);

  // ---- Till: today + heatmap
  const t = tillToday.find((r) => r.day === today);
  const tLast = tillToday.find((r) => r.day === addDays(today, -7));
  const todaySales = { amount: num(t?.amount), count: num(t?.n), sameDayLastWeek: num(tLast?.amount) };

  const tillByDay = new Map(tillDays.map((d) => [d.day, { amount: num(d.amount), count: num(d.n) }]));
  const firstMonday = addDays(mondayOf(today), -35);
  const heatmap = Array.from({ length: 6 }, (_, w) => {
    const weekStart = addDays(firstMonday, w * 7);
    return {
      weekLabel: formatCalendarDay(weekStart, { weekday: false }),
      days: Array.from({ length: 7 }, (_, d) => {
        const day = addDays(weekStart, d);
        const v = tillByDay.get(day);
        return { dateLabel: formatCalendarDay(day), amount: day > today ? null : (v?.amount ?? 0), count: v?.count ?? 0 };
      }),
    };
  });

  const activities = activityRows.map((a) => ({
    id: a.id,
    name: a.name,
    fee: a.fee == null ? null : num(a.fee),
    endsOn: formatCalendarDay(a.end_date, { weekday: false }),
    collected: num(a.collected),
    membersPaid: num(a.members_paid),
    fullyPaid: num(a.fully_paid),
  }));

  const transactions = recent.map((r) => ({
    id: String(r.id),
    receipt: r.receipt,
    when: formatDateTimeEAT(r.occurred_at),
    direction: r.is_transfer ? ("transfer" as const) : r.direction,
    amount: num(r.amount),
    party: r.sender_name ?? "Unknown",
    accountName: r.account,
    category: num(r.categories) > 1 ? "Split" : r.category,
    status: r.status,
  }));

  const queue = unsorted.map((u) => ({
    id: String(u.id),
    party: u.sender_name ?? "Unknown sender",
    amount: num(u.amount),
    when: formatDateTimeEAT(u.occurred_at),
  }));

  return {
    today,
    accounts: { till: bySlug.till, general: bySlug.general, cash: bySlug.cash },
    groupFunds,
    series,
    cashFlow,
    incomeBySource,
    flows,
    flowTrend: { in: cashFlow.map((m) => m.in), out: cashFlow.map((m) => m.out) },
    spending,
    todaySales,
    heatmap,
    activities,
    transactions,
    queue,
  };
}

export async function getUnsortedCount() {
  const [r] = await rows<{ n: string }>(sql`SELECT COUNT(*) AS n FROM payments WHERE status = 'unsorted'`);
  return num(r?.n);
}
