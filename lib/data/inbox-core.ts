// Loads everything the "To sort" inbox needs in a handful of queries, then runs the
// suggestion engine. Driver-agnostic (takes a `run` function) so scripts can test it;
// the app calls it through lib/data/inbox.ts, which adds the auth gate.

import { sql, type SQL } from "drizzle-orm";
import {
  suggest,
  type ActivityFacts,
  type InboxContext,
  type MemberFacts,
  type PayerFacts,
  type PlanLine,
  type Suggestion,
} from "@/lib/matching/suggest";

export type Run = <T>(query: SQL) => Promise<T[]>;

export type InboxPayment = {
  id: number;
  account: string;
  occurredAt: string; // ISO
  amount: number;
  senderName: string;
  senderPhone: string;
  note: string | null;
  suggestion: Suggestion;
};

export type InboxPayer = { id: number; displayName: string; phoneMasked: string; memberIds: number[] };

export type InboxCategory = { id: number; slug: string; name: string };

export type InboxData = {
  payments: InboxPayment[];
  totalAmount: number;
  members: MemberFacts[];
  payers: Record<number, InboxPayer>;
  activities: (ActivityFacts & { paidCount: number })[];
  categories: InboxCategory[];
  /** Paid so far per `${memberId}:${activityId}` on open activities (cents). */
  paid: Record<string, number>;
};

const n = (v: unknown) => (v == null ? 0 : Number(v));
const iso = (v: unknown) => (v instanceof Date ? v.toISOString() : new Date(String(v)).toISOString());

export async function loadInbox(run: Run): Promise<InboxData> {
  const [unsorted, payerRows, linkRows, memberRows, activityRows, paidRows, lastRows, countRows, categoryRows] =
    await Promise.all([
      run<{ id: number; account: string; occurred_at: Date | string; amount: string; sender_name: string | null; sender_phone_masked: string | null; note: string | null }>(sql`
        SELECT t.id, a.name AS account, t.occurred_at, t.amount, t.counterparty_name AS sender_name,
               t.counterparty_phone_masked AS sender_phone_masked, t.note
        FROM transactions t JOIN accounts a ON a.id = t.account_id
        WHERE t.status = 'unsorted' AND t.direction = 'in' AND t.type = 'payment_in'
        ORDER BY t.occurred_at DESC
        LIMIT 200`),
      run<{ id: number; display_name: string; phone_masked: string; name_variants: string[] | string }>(sql`
        SELECT id, display_name, phone_masked, name_variants FROM payers`),
      run<{ payer_id: number; member_id: number; times_confirmed: number; relationship: string | null }>(sql`
        SELECT payer_id, member_id, times_confirmed, relationship FROM payer_members
        ORDER BY times_confirmed DESC, last_confirmed_at DESC NULLS LAST`),
      run<{ id: number; full_name: string }>(sql`
        SELECT id, full_name FROM members WHERE active ORDER BY full_name`),
      run<{ id: number; name: string; fee_per_member: string | null; end_date: Date | string }>(sql`
        SELECT id, name, fee_per_member, deadline AS end_date FROM activities WHERE status = 'open' ORDER BY deadline, id`),
      run<{ member_id: number; activity_id: number; paid: string }>(sql`
        SELECT al.member_id, al.activity_id, SUM(al.amount) AS paid
        FROM allocations al
        JOIN activities ac ON ac.id = al.activity_id
        JOIN transactions t ON t.id = al.transaction_id
        WHERE ac.status = 'open' AND al.member_id IS NOT NULL AND t.direction = 'in' AND t.status <> 'not_group'
        GROUP BY 1, 2`),
      // The most recent sorted payment of each payer, with its allocations.
      run<{ payer_id: number; amount: string; member_id: number | null; activity_id: number | null; slug: string; line_amount: string }>(sql`
        WITH last AS (
          SELECT DISTINCT ON (payer_id) id, payer_id, amount
          FROM transactions WHERE status = 'sorted' AND type = 'payment_in' AND payer_id IS NOT NULL
          ORDER BY payer_id, occurred_at DESC
        )
        SELECT last.payer_id, last.amount, al.member_id, al.activity_id, c.slug, al.amount AS line_amount
        FROM last JOIN allocations al ON al.transaction_id = last.id JOIN categories c ON c.id = al.category_id
        ORDER BY al.id`),
      run<{ payer_id: number; slug: string; n: string }>(sql`
        SELECT t.payer_id, c.slug, COUNT(DISTINCT t.id) AS n
        FROM transactions t JOIN allocations al ON al.transaction_id = t.id JOIN categories c ON c.id = al.category_id
        WHERE t.status = 'sorted' AND t.type = 'payment_in' AND t.payer_id IS NOT NULL
        GROUP BY 1, 2`),
      // Kitty income a member payment can be sorted to (church support comes by bank, not here).
      run<{ id: number; slug: string; name: string }>(sql`
        SELECT id, slug, name FROM categories
        WHERE kind = 'income' AND kitty AND slug IN ('donation', 'other-income')
        ORDER BY sort_order`),
    ]);

  const members: MemberFacts[] = memberRows.map((m) => ({ id: m.id, fullName: m.full_name }));
  const openActivities: ActivityFacts[] = activityRows.map((a) => ({
    id: a.id,
    name: a.name,
    fee: a.fee_per_member == null ? null : n(a.fee_per_member),
    endDate: iso(a.end_date).slice(0, 10),
  }));
  const paid = new Map(paidRows.map((r) => [`${r.member_id}:${r.activity_id}`, n(r.paid)]));
  const ctx: InboxContext = { members, openActivities, paid };

  const payers: PayerFacts[] = payerRows.map((p) => ({
    id: p.id,
    displayName: p.display_name,
    phoneMasked: p.phone_masked ?? "",
    // postgres-js returns text[] as an array; PGlite may too. Guard against "{a,b}" strings.
    nameVariants: Array.isArray(p.name_variants)
      ? p.name_variants
      : String(p.name_variants ?? "").replace(/^\{|\}$/g, "").split(",").filter(Boolean).map((s) => s.replace(/^"|"$/g, "")),
    links: [],
    last: null,
    categoryCounts: {},
  }));
  const byId = new Map(payers.map((p) => [p.id, p]));
  for (const l of linkRows) {
    byId.get(l.payer_id)?.links.push({ memberId: l.member_id, timesConfirmed: n(l.times_confirmed), relationship: l.relationship });
  }
  for (const r of lastRows) {
    const p = byId.get(r.payer_id);
    if (!p) continue;
    p.last ??= { amount: n(r.amount), lines: [] };
    const line: PlanLine = { memberId: r.member_id, activityId: r.activity_id, category: r.slug, amount: n(r.line_amount) };
    p.last.lines.push(line);
  }
  for (const r of countRows) {
    const p = byId.get(r.payer_id);
    if (p) p.categoryCounts[r.slug] = n(r.n);
  }

  const payments: InboxPayment[] = unsorted.map((p) => {
    const amount = n(p.amount);
    const senderName = p.sender_name ?? "";
    const senderPhone = p.sender_phone_masked ?? "";
    return {
      id: p.id,
      account: p.account,
      occurredAt: iso(p.occurred_at),
      amount,
      senderName,
      senderPhone,
      note: p.note,
      suggestion: suggest({ senderName, senderPhone, amount }, payers, ctx),
    };
  });

  // Only the payers the client may need (candidates of unsorted payments), with their members.
  const neededPayers: Record<number, InboxPayer> = {};
  for (const p of payments) {
    for (const c of p.suggestion.candidates) {
      const f = byId.get(c.payerId)!;
      neededPayers[f.id] = { id: f.id, displayName: f.displayName, phoneMasked: f.phoneMasked, memberIds: f.links.map((l) => l.memberId) };
    }
  }

  const paidCount = new Map<number, number>();
  for (const a of openActivities) {
    if (!a.fee) continue;
    let count = 0;
    for (const [key, v] of paid) if (key.endsWith(`:${a.id}`) && v >= a.fee) count++;
    paidCount.set(a.id, count);
  }

  return {
    payments,
    totalAmount: payments.reduce((s, p) => s + p.amount, 0),
    members,
    payers: neededPayers,
    activities: openActivities.map((a) => ({ ...a, paidCount: paidCount.get(a.id) ?? 0 })),
    categories: categoryRows.map((c) => ({ id: c.id, slug: c.slug, name: c.name })),
    paid: Object.fromEntries(paid),
  };
}
