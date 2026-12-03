import "server-only";
import { sql } from "drizzle-orm";
import { EAT, num, readDb, rows } from "./sql";
import { addDays, eatDate, eatMidnight, monthLabels, monthStart } from "./time";
import { formatCalendarDay, formatDateTimeEAT } from "@/lib/format";
import { getKitty } from "@/lib/services/kitty";
import { canResetDemo, isDemo } from "@/lib/services/demo";

// Read model for the Home dashboard (requirements §9). Every figure is calculated from
// transactions and allocations; the kitty split comes from the kitty service.

/** Movements between the group's own pots, never income or spending. */
const NOT_FLOW = sql`t.type NOT IN ('cash_deposit', 'pochi_movement', 'fuliza') AND t.status <> 'not_group'`;
const eatDay = sql`(t.occurred_at AT TIME ZONE ${EAT})::date`;
const eatMonth = sql`to_char(t.occurred_at AT TIME ZONE ${EAT}, 'YYYY-MM')`;

export type DashboardData = Awaited<ReturnType<typeof getDashboardData>>;

export async function getDashboardData() {
  const db = await readDb(); // signed-in check + request time
  const today = eatDate(new Date());
  const from30 = eatMidnight(addDays(today, -29));
  const from60 = eatMidnight(addDays(today, -59));
  const sixMonthsStart = monthStart(today, -5);
  const year = today.slice(0, 4);

  const [kitty, accounts, dailyNet, monthly, incomeRows, rolling, spendRows, registration, activityRows, recent, unsorted, demo] = await Promise.all([
    getKitty(db),

    rows<{ slug: string; name: string; detail: string | null; balance: string }>(sql`
      SELECT a.slug, a.name, a.detail,
             a.opening_balance + COALESCE(SUM(CASE WHEN t.direction = 'in' THEN t.amount ELSE -t.amount END), 0) AS balance
      FROM accounts a LEFT JOIN transactions t ON t.account_id = a.id AND t.status <> 'not_group'
      GROUP BY a.id ORDER BY a.id`),

    // Net movement per day (wallet + cash) for the last 30 days, to walk the balance back.
    rows<{ day: string; net: string }>(sql`
      SELECT ${eatDay}::text AS day, SUM(CASE WHEN t.direction = 'in' THEN t.amount ELSE -t.amount END) AS net
      FROM transactions t
      WHERE t.status <> 'not_group' AND t.occurred_at >= ${from30.toISOString()}
      GROUP BY 1`),

    rows<{ month: string; money_in: string; money_out: string }>(sql`
      SELECT ${eatMonth} AS month,
             SUM(CASE WHEN t.direction = 'in' THEN t.amount ELSE 0 END) AS money_in,
             SUM(CASE WHEN t.direction = 'out' THEN t.amount ELSE 0 END) AS money_out
      FROM transactions t
      WHERE ${NOT_FLOW} AND t.occurred_at >= ${eatMidnight(sixMonthsStart).toISOString()}
      GROUP BY 1 ORDER BY 1`),

    // Income by source: sorted money by its allocation's category; unsorted money as its own bucket.
    rows<{ month: string; source: string; amount: string }>(sql`
      SELECT ${eatMonth} AS month, COALESCE(c.slug, 'unsorted') AS source, SUM(COALESCE(x.amount, t.amount)) AS amount
      FROM transactions t
      LEFT JOIN allocations x ON x.transaction_id = t.id
      LEFT JOIN categories c ON c.id = x.category_id
      WHERE t.direction = 'in' AND ${NOT_FLOW} AND t.occurred_at >= ${eatMidnight(sixMonthsStart).toISOString()}
      GROUP BY 1, 2`),

    rows<{ period: string; money_in: string; money_out: string }>(sql`
      SELECT CASE WHEN t.occurred_at >= ${from30.toISOString()} THEN 'current' ELSE 'previous' END AS period,
             SUM(CASE WHEN t.direction = 'in' THEN t.amount ELSE 0 END) AS money_in,
             SUM(CASE WHEN t.direction = 'out' THEN t.amount ELSE 0 END) AS money_out
      FROM transactions t
      WHERE ${NOT_FLOW} AND t.occurred_at >= ${from60.toISOString()}
      GROUP BY 1`),

    // Spending by service (Transport, Food…), else by category (M-PESA fees, Welfare…), last 60 days.
    rows<{ key: string; name: string; period: string; amount: string }>(sql`
      SELECT lower(COALESCE(s.name, c.name)) AS key, COALESCE(s.name, c.name) AS name,
             CASE WHEN t.occurred_at >= ${from30.toISOString()} THEN 'current' ELSE 'previous' END AS period,
             SUM(x.amount) AS amount
      FROM transactions t
      JOIN allocations x ON x.transaction_id = t.id
      JOIN categories c ON c.id = x.category_id
      LEFT JOIN activity_services s ON s.id = x.activity_service_id
      WHERE t.direction = 'out' AND c.kind = 'expense' AND ${NOT_FLOW} AND t.occurred_at >= ${from60.toISOString()}
      GROUP BY 1, 2, 3`),

    // Registration this year: members registered and the amount.
    rows<{ id: number; name: string; fee: string; members: string; amount: string }>(sql`
      SELECT a.id, a.name, a.fee_per_member AS fee,
             COUNT(DISTINCT x.member_id) AS members, COALESCE(SUM(x.amount), 0) AS amount
      FROM activities a
      LEFT JOIN (
        SELECT x.activity_id, x.member_id, x.amount FROM allocations x JOIN transactions t ON t.id = x.transaction_id
        WHERE t.direction = 'in' AND t.status <> 'not_group' AND x.member_id IS NOT NULL
      ) x ON x.activity_id = a.id
      WHERE a.kind = 'registration' AND to_char(a.activity_date, 'YYYY') = ${year}
      GROUP BY a.id ORDER BY a.activity_date DESC LIMIT 1`),

    // Open activities: collected from members vs expected (fee × participants).
    rows<{ id: number; name: string; fee: string; activity_date: string; collection_start: string; deadline: string; collected: string; members_paid: string; participants: string }>(sql`
      SELECT a.id, a.name, a.fee_per_member AS fee, a.activity_date::text, a.collection_start::text, a.deadline::text,
             COALESCE((SELECT SUM(x.amount) FROM allocations x JOIN transactions t ON t.id = x.transaction_id
                       WHERE x.activity_id = a.id AND x.member_id IS NOT NULL AND t.direction = 'in' AND t.status <> 'not_group'), 0) AS collected,
             (SELECT COUNT(DISTINCT x.member_id) FROM allocations x JOIN transactions t ON t.id = x.transaction_id
              WHERE x.activity_id = a.id AND x.member_id IS NOT NULL AND t.direction = 'in' AND t.status <> 'not_group') AS members_paid,
             (SELECT COUNT(*) FROM activity_participants p WHERE p.activity_id = a.id AND p.status <> 'withdrawn') AS participants
      FROM activities a
      WHERE a.status = 'open' AND a.kind = 'activity'
      ORDER BY a.activity_date, a.id`),

    rows<{
      id: number; receipt: string | null; occurred_at: Date | string; direction: "in" | "out"; type: string; amount: string;
      counterparty: string | null; account: string; status: "sorted" | "unsorted" | "not_group"; category: string | null; categories: string;
    }>(sql`
      SELECT t.id, t.mpesa_receipt AS receipt, t.occurred_at, t.direction, t.type, t.amount, t.counterparty_name AS counterparty,
             a.name AS account, t.status,
             MIN(COALESCE(s.name, c.name)) AS category, COUNT(DISTINCT COALESCE(s.name, c.name)) AS categories
      FROM transactions t
      JOIN accounts a ON a.id = t.account_id
      LEFT JOIN allocations x ON x.transaction_id = t.id
      LEFT JOIN categories c ON c.id = x.category_id
      LEFT JOIN activity_services s ON s.id = x.activity_service_id
      WHERE t.status <> 'not_group'
      GROUP BY t.id, a.name
      ORDER BY t.occurred_at DESC, t.id DESC
      LIMIT 14`),

    rows<{ id: number; counterparty: string | null; amount: string; occurred_at: Date | string }>(sql`
      SELECT t.id, t.counterparty_name AS counterparty, t.amount, t.occurred_at
      FROM transactions t WHERE t.status = 'unsorted' AND t.direction = 'in'
      ORDER BY t.occurred_at DESC LIMIT 12`),

    isDemo(db),
  ]);

  // ---- Balances and the 30-day series (walked back from today's total)
  const bySlug = Object.fromEntries(accounts.map((b) => [b.slug, { ...b, balance: num(b.balance) }]));
  const netByDay = new Map(dailyNet.map((d) => [d.day, num(d.net)]));
  const series: { label: string; balance: number }[] = [];
  let closing = kitty.total;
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
      registrations: get("registration"),
      activities: get("activity"),
      church: get("church-support"),
      donations: get("donation", "other-income"),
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

  const spendKeys = [...new Set(spendRows.map((r) => r.key))];
  const spending = spendKeys
    .map((key) => {
      const get = (period: string) => num(spendRows.find((r) => r.key === key && r.period === period)?.amount);
      return { key, label: spendRows.find((r) => r.key === key)!.name, amount: get("current"), lastMonth: get("previous") };
    })
    .filter((c) => c.amount > 0 || c.lastMonth > 0);

  const reg = registration[0];
  const daysTo = (iso: string) => Math.round((Date.parse(iso) - Date.parse(today)) / 86_400_000);

  return {
    today,
    demo,
    kitty: { total: kitty.total, kitty: kitty.kitty, held: kitty.held, notSorted: kitty.notSorted },
    accounts: [bySlug.wallet, bySlug.cash].filter((a) => a != null),
    series,
    cashFlow,
    incomeBySource,
    flows,
    flowTrend: { in: cashFlow.map((m) => m.in), out: cashFlow.map((m) => m.out) },
    spending,
    registration: reg ? { name: reg.name, fee: num(reg.fee), members: num(reg.members), amount: num(reg.amount) } : null,
    activities: activityRows.map((a) => {
      const participants = num(a.participants);
      return {
        id: a.id,
        name: a.name,
        fee: num(a.fee),
        collected: num(a.collected),
        expected: num(a.fee) * participants,
        membersPaid: num(a.members_paid),
        participants,
        planned: a.collection_start > today,
        deadlineLabel: formatCalendarDay(a.deadline, { weekday: false }),
        daysToDeadline: daysTo(a.deadline),
      };
    }),
    transactions: recent.map((r) => ({
      id: String(r.id),
      receipt: r.receipt ?? "Cash",
      when: formatDateTimeEAT(r.occurred_at),
      direction: ["cash_deposit", "pochi_movement", "fuliza"].includes(r.type) ? ("transfer" as const) : r.direction,
      amount: num(r.amount),
      party: r.counterparty ?? "Unknown",
      accountName: r.account,
      category: num(r.categories) > 1 ? "Split" : r.category,
      status: r.status === "unsorted" ? ("unsorted" as const) : ("sorted" as const),
    })),
    queue: unsorted.map((u) => ({
      id: String(u.id),
      party: u.counterparty ?? "Unknown sender",
      amount: num(u.amount),
      when: formatDateTimeEAT(u.occurred_at),
    })),
  };
}

export async function getUnsortedCount() {
  const [r] = await rows<{ n: string }>(sql`SELECT COUNT(*) AS n FROM transactions WHERE status = 'unsorted' AND direction = 'in'`);
  return num(r?.n);
}

/** For the "Demo data" badge, and whether it offers Reset demo. */
export async function getDemoState() {
  const db = await readDb();
  const [demo, canReset] = await Promise.all([isDemo(db), canResetDemo(db)]);
  return { demo, canReset };
}
