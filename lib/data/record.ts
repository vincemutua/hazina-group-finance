import "server-only";
import { and, asc, eq, inArray, isNull, ne } from "drizzle-orm";
import { events, paymentMembers, paymentsIn, people } from "@/db/schema";
import { eatToday, toEatInput } from "@/lib/format";
import { allProviders } from "@/lib/services/money-out";
import { readDb } from "./read";

export type RecordPerson = { id: number; name: string; role: "member" | "patron" | "matron" };
export type RecordEvent = { id: number; type: "registration" | "event" | "collection"; name: string; eventDate: string; amountPerPerson: number; paidIds: number[] };

/** What the Record forms choose from: people, open events (with who has paid), providers. */
export async function getRecordOptions() {
  const db = await readDb();
  const now = new Date();
  const [ppl, open, provs] = await Promise.all([
    db.select({ id: people.id, name: people.fullName, role: people.role }).from(people).orderBy(asc(people.fullName)),
    db
      .select()
      .from(events)
      .where(and(isNull(events.closedAt), ne(events.state, "cancelled")))
      .orderBy(asc(events.eventDate)),
    allProviders(db),
  ]);
  const paid = open.length
    ? await db
        .select({ eventId: paymentsIn.eventId, personId: paymentMembers.personId })
        .from(paymentMembers)
        .innerJoin(paymentsIn, eq(paymentsIn.id, paymentMembers.paymentId))
        .where(inArray(paymentsIn.eventId, open.map((e) => e.id)))
    : [];
  const eventsOut: RecordEvent[] = open.map((e) => ({
    id: e.id,
    type: e.type,
    name: e.name,
    eventDate: e.eventDate,
    amountPerPerson: e.amountPerPerson,
    paidIds: paid.filter((p) => p.eventId === e.id).map((p) => p.personId),
  }));
  return {
    people: ppl as RecordPerson[],
    events: eventsOut,
    providers: provs.map((p) => ({ name: p.name, item: p.usualItem })),
    now: toEatInput(now),
    today: eatToday(now),
  };
}

export type RecordOptions = Awaited<ReturnType<typeof getRecordOptions>>;
