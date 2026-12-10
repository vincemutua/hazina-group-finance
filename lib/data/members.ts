import "server-only";
import { and, asc, desc, eq, inArray } from "drizzle-orm";
import { events, paymentMembers, paymentsIn, people } from "@/db/schema";
import { normalizeName } from "@/lib/names";
import { eatToday } from "@/lib/format";
import { eventTotals, emptyTotals } from "@/lib/repositories/totals";
import type { Role } from "@/lib/validation/schemas";
import { readDb } from "./read";

/** This year's registration, and what it has collected so far. */
async function registrationFor(db: Awaited<ReturnType<typeof readDb>>, year: string) {
  const [reg] = await db
    .select()
    .from(events)
    .where(and(eq(events.type, "registration"), eq(events.name, `Registration ${year}`)));
  if (!reg) return null;
  const t = (await eventTotals(db, [reg.id])).get(reg.id) ?? emptyTotals();
  return { ...reg, totals: t };
}

/** Every amount someone has paid (or had paid for them), with what it was for. */
async function contributions(db: Awaited<ReturnType<typeof readDb>>, personIds?: number[]) {
  return db
    .select({
      personId: paymentMembers.personId,
      amount: paymentMembers.amount,
      paidAt: paymentsIn.paidAt,
      thirdParty: paymentsIn.thirdParty,
      payer: paymentsIn.payerName,
      method: paymentsIn.method,
      purpose: paymentsIn.purpose,
      eventId: events.id,
      eventName: events.name,
      eventType: events.type,
      eventDate: events.eventDate,
    })
    .from(paymentMembers)
    .innerJoin(paymentsIn, eq(paymentsIn.id, paymentMembers.paymentId))
    .leftJoin(events, eq(events.id, paymentsIn.eventId))
    .where(personIds ? inArray(paymentMembers.personId, personIds.length ? personIds : [-1]) : undefined)
    .orderBy(desc(paymentsIn.paidAt));
}

export type MemberRow = {
  id: number;
  name: string;
  role: Role;
  memberSince: string | null;
  registered: boolean;
  joined: number;
  total: number;
};

/** The Members list (§9.4): search, role filter, "registered this year". */
export async function listMembers({ q = "", role }: { q?: string; role?: Role | "" } = {}) {
  const db = await readDb();
  const year = eatToday().slice(0, 4);
  const [all, reg, paid] = await Promise.all([db.select().from(people).orderBy(asc(people.fullName)), registrationFor(db, year), contributions(db)]);
  const key = normalizeName(q);

  const rows: MemberRow[] = all
    .filter((p) => (!role || p.role === role) && (!key || p.nameKey.includes(key)))
    .map((p) => {
      const mine = paid.filter((c) => c.personId === p.id);
      return {
        id: p.id,
        name: p.fullName,
        role: p.role,
        memberSince: p.memberSince,
        registered: !!reg && mine.some((c) => c.eventId === reg.id),
        joined: new Set(mine.filter((c) => c.eventType !== "registration" && c.eventDate?.startsWith(year)).map((c) => c.eventId)).size,
        total: mine.reduce((s, c) => s + c.amount, 0),
      };
    });

  const counts = {
    all: all.length,
    member: all.filter((p) => p.role === "member").length,
    patron: all.filter((p) => p.role === "patron").length,
    matron: all.filter((p) => p.role === "matron").length,
  };
  return { rows, counts, year, registration: reg };
}

/** A member page (§9.4): role, member since, history timeline, totals, participation. */
export async function getMember(id: number) {
  const db = await readDb();
  const [p] = await db.select().from(people).where(eq(people.id, id));
  if (!p) return null;
  const year = eatToday().slice(0, 4);
  const history = await contributions(db, [id]);
  const by = (t: "registration" | "event" | "collection") => history.filter((h) => h.eventType === t).reduce((s, h) => s + h.amount, 0);
  const thisYear = history.filter((h) => h.eventType !== "registration" && h.eventDate?.startsWith(year));
  return {
    person: p,
    year,
    history,
    totals: { all: history.reduce((s, h) => s + h.amount, 0), registration: by("registration"), event: by("event"), collection: by("collection") },
    registeredThisYear: history.some((h) => h.eventType === "registration" && h.eventName === `Registration ${year}`),
    joinedThisYear: [...new Map(thisYear.map((h) => [h.eventId, { id: h.eventId!, name: h.eventName!, date: h.eventDate! }])).values()].sort((a, b) => a.date.localeCompare(b.date)),
  };
}

export type MemberDetail = NonNullable<Awaited<ReturnType<typeof getMember>>>;
