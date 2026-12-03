import "server-only";
import { sql } from "drizzle-orm";
import { num, readDb, rows } from "./sql";
import { eatDate } from "./time";

// Read model for the Members page: each member with the payers linked to them, and whether
// they have paid this year's registration (the year's roster, requirements §4.1).

export type MemberPayer = { id: number; name: string; phone: string; relationship: string | null; timesConfirmed: number };
export type MemberRow = {
  id: number;
  fullName: string;
  phone: string | null;
  active: boolean;
  /** null when this year has no registration activity yet. */
  registered: boolean | null;
  payers: MemberPayer[];
};

export async function getMembersData() {
  await readDb(); // signed-in check + request time
  const year = eatDate(new Date()).slice(0, 4);
  const [memberRows, links, reg, paidReg] = await Promise.all([
    rows<{ id: number; full_name: string; phone: string | null; active: boolean }>(sql`
      SELECT id, full_name, phone, active FROM members ORDER BY full_name`),
    rows<{ member_id: number; payer_id: number; display_name: string; phone_masked: string; relationship: string | null; times_confirmed: number }>(sql`
      SELECT pm.member_id, p.id AS payer_id, p.display_name, p.phone_masked, pm.relationship, pm.times_confirmed
      FROM payer_members pm JOIN payers p ON p.id = pm.payer_id
      ORDER BY (pm.relationship = 'self') DESC NULLS LAST, pm.times_confirmed DESC, p.display_name`),
    rows<{ id: number; name: string; fee: string }>(sql`
      SELECT id, name, fee_per_member AS fee FROM activities
      WHERE kind = 'registration' AND to_char(activity_date, 'YYYY') = ${year} ORDER BY id LIMIT 1`),
    rows<{ member_id: number }>(sql`
      SELECT al.member_id FROM allocations al
      JOIN activities a ON a.id = al.activity_id
      JOIN transactions t ON t.id = al.transaction_id
      WHERE a.kind = 'registration' AND to_char(a.activity_date, 'YYYY') = ${year}
        AND t.direction = 'in' AND t.status <> 'not_group' AND al.member_id IS NOT NULL
      GROUP BY al.member_id HAVING SUM(al.amount) > 0`),
  ]);

  const registration = reg[0] ? { id: reg[0].id, name: reg[0].name, fee: num(reg[0].fee) } : null;
  const registered = new Set(paidReg.map((r) => r.member_id));
  const payersOf = new Map<number, MemberPayer[]>();
  for (const l of links) {
    const list = payersOf.get(l.member_id) ?? [];
    list.push({ id: l.payer_id, name: l.display_name, phone: l.phone_masked, relationship: l.relationship, timesConfirmed: num(l.times_confirmed) });
    payersOf.set(l.member_id, list);
  }

  const members: MemberRow[] = memberRows.map((m) => ({
    id: m.id,
    fullName: m.full_name,
    phone: m.phone,
    active: m.active,
    registered: registration ? registered.has(m.id) : null,
    payers: payersOf.get(m.id) ?? [],
  }));
  return {
    year,
    registration,
    members,
    payerCount: new Set(links.map((l) => l.payer_id)).size,
  };
}

/** Members to pick from (payer links, expected participants). */
export async function getMemberOptions() {
  await readDb();
  const list = await rows<{ id: number; full_name: string }>(sql`SELECT id, full_name FROM members WHERE active ORDER BY full_name`);
  return list.map((m) => ({ id: m.id, name: m.full_name }));
}

export type MemberOption = Awaited<ReturnType<typeof getMemberOptions>>[number];
