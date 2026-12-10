// Loads the demo scenario through the same services as the forms (requirements v4 §14), in date
// order, so every rule applies and every total is calculated. Used by `npm run seed` and by the
// Reset demo button.

import { sql } from "drizzle-orm";
import type { Db } from "@/db/client";
import { eatToday, monthRange, shiftMonth } from "@/lib/format";
import { balancesAt } from "@/lib/repositories/totals";
import { recordBalanceCheck } from "@/lib/services/balance";
import { depositCash } from "@/lib/services/cash";
import { closeEvent, createEvent, createRegistration, setBudget } from "@/lib/services/events";
import { recordMoneyIn, type MoneyIn } from "@/lib/services/money-in";
import { recordMoneyOut, type MoneyOut } from "@/lib/services/money-out";
import { createPerson } from "@/lib/services/people";
import { markDemo } from "@/lib/services/settings";
import type { Person } from "@/db/schema";
import { chargeFor, MEMBERS, PARENTS, PATRONS } from "./scenario";

/** Empty every table (the books start again). */
export async function clearAll(db: Db) {
  await db.execute(
    sql`TRUNCATE event_budget, out_breakdown, payment_members, payments_in, payments_out, cash_deposits, events, people, providers, balance_checks, monthly_reports, app_meta RESTART IDENTITY CASCADE`,
  );
}

const ksh = (n: number) => Math.round(n * 100);
/** "2026-01-10", "09:14" → that moment in Nairobi. */
const at = (day: string, time = "10:00") => new Date(`${day}T${time}:00+03:00`);
const addDays = (day: string, n: number) => new Date(Date.parse(`${day}T12:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);

export async function loadDemo(db: Db, now = new Date()) {
  let refN = 0;
  // Made-up references in M-PESA's shape (10 letters and digits), unique and the same every run.
  const ref = () => `SL${(++refN * 7_919 + 100_000).toString(36).toUpperCase().padStart(8, "0")}`;

  await clearAll(db);

  const person = new Map<string, Person>();
  for (const name of MEMBERS) person.set(name, await createPerson(db, { fullName: name }));
  for (const p of PATRONS) person.set(p.name, await createPerson(db, { fullName: p.name, role: p.role }));
  const id = (name: string) => person.get(name)!.id;
  const parentOf = (name: string) => PARENTS.find((p) => p.children.includes(name));

  const pay = (over: Partial<MoneyIn> & Pick<MoneyIn, "amount" | "paidAt" | "purpose">) =>
    recordMoneyIn(
      db,
      { method: "mpesa", mpesaRef: ref(), payerName: "", phoneMasked: "", thirdParty: false, eventId: null, memberIds: [], newMembers: [], newRole: "member", note: "", ...over },
      now,
    );
  const spend = (over: Partial<MoneyOut> & Pick<MoneyOut, "amount" | "paidAt" | "recipientName">) => {
    const method = over.method ?? "mpesa";
    return recordMoneyOut(
      db,
      {
        method,
        mpesaRef: method === "mpesa" ? ref() : "",
        phoneMasked: "",
        fee: method === "mpesa" ? chargeFor(over.amount) : 0,
        throughPerson: false,
        item: "",
        breakdown: [],
        eventId: null,
        note: "",
        ...over,
      },
      now,
    );
  };

  /**
   * Members pay for an event: on their own, or through a parent for all their children at once.
   * `cash` lists members who paid cash.
   */
  async function collect(eventId: number, purpose: "registration" | "event" | "collection", names: readonly string[], fee: number, from: string, opts: { cash?: string[]; more?: (n: string) => number; step?: number } = {}) {
    const done = new Set<string>();
    const cashIds: number[] = [];
    let i = 0;
    for (const name of names) {
      if (done.has(name)) continue;
      const day = addDays(from, Math.floor(i * (opts.step ?? 1.3)));
      const time = `${String(7 + (i % 13)).padStart(2, "0")}:${String((i * 17) % 60).padStart(2, "0")}`;
      i++;
      const parent = parentOf(name);
      if (parent && purpose !== "collection") {
        const kids = parent.children.filter((c) => names.includes(c));
        kids.forEach((k) => done.add(k));
        await pay({ purpose, eventId, payerName: parent.payer, phoneMasked: "0722***" + String(100 + i).slice(-3), thirdParty: true, memberIds: kids.map(id), amount: fee * kids.length, paidAt: at(day, time) });
        continue;
      }
      done.add(name);
      const amount = opts.more?.(name) ?? fee;
      const cash = opts.cash?.includes(name);
      const r = await pay({
        method: cash ? "cash" : "mpesa",
        mpesaRef: cash ? "" : undefined,
        purpose,
        eventId,
        payerName: name.toUpperCase(),
        phoneMasked: cash ? "" : "07" + String(10 + (i % 89)).padStart(2, "0") + "***" + String(200 + i).slice(-3),
        memberIds: [id(name)],
        amount,
        paidAt: at(day, time),
      });
      if (cash) cashIds.push(r.id);
    }
    return cashIds;
  }

  // ---- January–February: Registration 2026 starts the kitty.
  const reg = await createRegistration(db, { year: 2026, amountPerPerson: ksh(100), date: "2026-01-04" });
  const registered = MEMBERS.slice(0, 36);
  const regCash = await collect(reg.id, "registration", registered, ksh(100), "2026-01-06", { cash: ["Oscar Wekesa", "Pauline Nduta"] });
  await depositCash(db, { paymentIds: regCash, depositedAt: at("2026-02-27", "16:30"), mpesaRef: ref() }, now);

  // ---- March: mass animation (a collection: Ksh 300 is a guide, some give more).
  const mass1 = await createEvent(db, { type: "collection", name: "Mass animation (March)", venue: "Holy Cross Parish", eventDate: "2026-03-29", amountPerPerson: ksh(300) });
  await collect(mass1.id, "collection", MEMBERS.slice(0, 20), ksh(300), "2026-03-16", { step: 0.6, more: (n) => (n.length % 5 === 0 ? ksh(500) : ksh(300)) });
  await pay({ purpose: "collection", eventId: mass1.id, payerName: "JOSEPH KARANJA", memberIds: [id("Joseph Karanja")], amount: ksh(1000), paidAt: at("2026-03-27", "18:10") });
  await pay({ purpose: "collection", eventId: mass1.id, payerName: "AGNES WAMBUI", memberIds: [id("Agnes Wambui")], amount: ksh(1000), paidAt: at("2026-03-28", "08:45") });
  await spend({ eventId: mass1.id, recipientName: "HOLY CROSS PARISH", item: "Offertory", amount: ksh(3500), paidAt: at("2026-03-29", "12:30") });
  await spend({ eventId: mass1.id, recipientName: "FR. THOMAS OMONDI", item: "Mass stipend", amount: ksh(2000), paidAt: at("2026-03-29", "12:40") });
  await closeEvent(db, mass1.id, at("2026-03-31", "19:00"));

  // ---- April and June: a youth donation, and welfare paid from the kitty.
  await pay({ purpose: "donation", payerName: "IAN KAMAU", memberIds: [id("Ian Kamau")], amount: ksh(500), paidAt: at("2026-04-12", "14:20") });
  await spend({ recipientName: "MARY ATIENO", item: "Welfare", amount: ksh(2000), paidAt: at("2026-06-18", "11:05"), note: "Get-well gift for a member's mother" });

  // ---- July–August: Team Building (event), church support, money through the chairperson.
  const tb = await createEvent(db, { type: "event", name: "Team Building 2026", venue: "Ngong Hills", eventDate: "2026-08-15", amountPerPerson: ksh(1200) });
  await setBudget(db, tb.id, [
    { item: "Transport", amount: ksh(16_000) },
    { item: "Food", amount: ksh(15_000) },
    { item: "Entry fee", amount: ksh(6_000) },
    { item: "Water", amount: ksh(2_000) },
    { item: "Snacks", amount: ksh(1_500) },
  ]);
  const tbCash = await collect(tb.id, "event", MEMBERS.slice(0, 30), ksh(1200), "2026-07-01", { cash: ["Victor Mutua", "Lucy Achieng"] });
  await pay({ purpose: "church", eventId: tb.id, payerName: "KCB BANK", amount: ksh(10_000), paidAt: at("2026-07-28", "11:00"), note: "Parish youth budget" });
  await depositCash(db, { paymentIds: tbCash, depositedAt: at("2026-08-10", "17:00"), mpesaRef: ref() }, now);
  await spend({ eventId: tb.id, recipientName: "SUPER METRO", item: "Transport", amount: ksh(16_500), paidAt: at("2026-08-10", "09:30") });
  await spend({
    eventId: tb.id,
    recipientName: "COLLINS OMONDI",
    throughPerson: true,
    amount: ksh(24_000),
    paidAt: at("2026-08-14", "15:00"),
    note: "Chairperson pays the providers on the day",
    breakdown: [
      { item: "Food", provider: "Mama Oliech Catering", amount: ksh(15_000) },
      { item: "Entry fee", provider: "Ngong Hills Park", amount: ksh(6_000) },
      { item: "Water", provider: "Quench Water", amount: ksh(1_800) },
      { item: "Snacks", provider: "Mwangi Stores", amount: ksh(1_200) },
    ],
  });
  await closeEvent(db, tb.id, at("2026-08-20", "20:00"));

  // ---- September–October: a donation, then the second mass animation.
  await pay({ purpose: "donation", payerName: "GRACE AKINYI", memberIds: [id("Grace Akinyi")], amount: ksh(300), paidAt: at("2026-09-06", "10:15") });
  const mass2 = await createEvent(db, { type: "collection", name: "Mass animation (October)", venue: "Holy Cross Parish", eventDate: "2026-10-25", amountPerPerson: ksh(300) });
  await collect(mass2.id, "collection", MEMBERS.slice(10, 28), ksh(300), "2026-10-12", { step: 0.7 });
  await pay({ purpose: "collection", eventId: mass2.id, payerName: "ROSE ADHIAMBO", memberIds: [id("Rose Adhiambo")], amount: ksh(1500), paidAt: at("2026-10-24", "19:30") });
  await spend({ eventId: mass2.id, recipientName: "HOLY CROSS PARISH", item: "Offertory", amount: ksh(3000), paidAt: at("2026-10-25", "12:30") });
  await spend({ eventId: mass2.id, recipientName: "FR. THOMAS OMONDI", item: "Mass stipend", amount: ksh(2000), paidAt: at("2026-10-25", "12:35") });
  await closeEvent(db, mass2.id, at("2026-10-31", "18:00"));

  // ---- November–December: the current event (payments coming in), and one coming up.
  const party = await createEvent(db, { type: "event", name: "Christmas Party", venue: "Church Hall", eventDate: "2026-12-20", amountPerPerson: ksh(800) });
  await collect(party.id, "event", MEMBERS.slice(0, 18), ksh(800), "2026-11-24", { step: 0.85, cash: ["Moses Kiplagat"] });
  await setBudget(db, party.id, [
    { item: "Food", amount: ksh(10_000) },
    { item: "Decorations", amount: ksh(2_000) },
    { item: "Snacks", amount: ksh(1_500) },
  ]);
  await spend({ eventId: party.id, recipientName: "SWEET BITES CAKES", item: "Food", amount: ksh(4000), paidAt: at("2026-12-06", "13:10"), note: "Cake deposit" });
  // Covered by the church: free for members; the parish shares the budget, the group organizes.
  const youthDay = await createEvent(db, { type: "event", name: "Youth Day 2027", venue: "Parish grounds", eventDate: "2027-01-24", amountPerPerson: 0 });
  await setBudget(db, youthDay.id, [
    { item: "Food", amount: ksh(12_000) },
    { item: "Sound system", amount: ksh(5_000) },
    { item: "Water", amount: ksh(1_500) },
  ]);
  await createEvent(db, { type: "event", name: "Youth Retreat", venue: "Limuru", eventDate: "2027-02-13", amountPerPerson: ksh(2500) });

  // ---- Monthly balance checks, January to last month: the real M-PESA balance matched.
  const thisMonth = eatToday(now).slice(0, 7);
  for (let m = "2026-01"; m < thisMonth && m <= "2026-11"; m = shiftMonth(m, 1)) {
    const { kitty } = await balancesAt(db, monthRange(m).to);
    await recordBalanceCheck(db, { month: m, actualBalance: kitty }, now);
  }

  await markDemo(db, true);
  return { members: MEMBERS.length, patrons: PATRONS.length };
}
