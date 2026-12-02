// Seeded mock-data generator. Writes 12 months of realistic, M-PESA-shaped records
// for a church youth group, ending "today". Same seed + same anchor date = same data.
//
//   npm run db:seed                     anchor = today (East Africa Time)
//   SEED_TODAY=2026-11-28 npm run db:seed
//
// Everything here is invented: names are common Kenyan names picked at random, phone
// numbers are masked placeholders, receipts follow M-PESA's 10-character shape.
// Fees are illustrative until the Safaricom tariffs are confirmed (requirements §10).

import { config } from "dotenv";
config({ path: ".env.local" });

const { closeDb, getDb } = await import("./client");
const s = await import("./schema");
const { sql } = await import("drizzle-orm");
const { normalizeName } = await import("../lib/names");

// ---------------------------------------------------------------- random

let state = Number(process.env.SEED ?? 2026) >>> 0;
function rand() {
  // mulberry32
  state = (state + 0x6d2b79f5) >>> 0;
  let t = state;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
const int = (min: number, max: number) => min + Math.floor(rand() * (max - min + 1));
const pick = <T,>(xs: readonly T[]) => xs[Math.floor(rand() * xs.length)]!;
const chance = (p: number) => rand() < p;
const KSH = (shillings: number) => Math.round(shillings * 100);

// ---------------------------------------------------------------- dates (EAT = UTC+3, no DST)

const DAY = 86_400_000;
const todayEat = () => new Date(Date.now() + 3 * 3600_000).toISOString().slice(0, 10);
const ANCHOR = process.env.SEED_TODAY ?? todayEat(); // YYYY-MM-DD
const anchorMs = Date.parse(ANCHOR + "T00:00:00Z");
const startMs = Date.UTC(new Date(anchorMs).getUTCFullYear() - 1, new Date(anchorMs).getUTCMonth(), 1);

/** A Date at the given EAT wall-clock time on the day `ms` (UTC midnight of that calendar day). */
const at = (dayMs: number, hour: number, minute = int(0, 59)) => new Date(dayMs + (hour - 3) * 3600_000 + minute * 60_000);
const isoDate = (ms: number) => new Date(ms).toISOString().slice(0, 10);
const weekday = (ms: number) => new Date(ms).getUTCDay(); // 0 = Sunday

// ---------------------------------------------------------------- receipts

const used = new Set<string>();
const ALNUM = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789";
/** M-PESA-shaped code: year letter, month letter, 8 random characters. */
function receipt(when: Date) {
  const year = "QRSTUVWXYZ"[(when.getUTCFullYear() - 2022) % 10]!;
  const month = "ABCDEFGHIJKL"[when.getUTCMonth()]!;
  for (;;) {
    let code = year + month;
    for (let i = 0; i < 8; i++) code += ALNUM[int(0, 35)];
    if (!used.has(code)) {
      used.add(code);
      return code;
    }
  }
}
let cashSeq = 0;
const cashReceipt = () => `CASH-${String(++cashSeq).padStart(4, "0")}`;

const maskPhone = () => `07${int(0, 9)}${int(0, 9)}***${int(0, 9)}${int(0, 9)}${int(0, 9)}`;

// ---------------------------------------------------------------- people

const SURNAMES = [
  "NJERI", "KAMAU", "OTIENO", "WAMBUI", "MWANGI", "ODHIAMBO", "KARIUKI", "ACHIENG", "MUTUA", "WANJIKU",
  "CHEBET", "KIPRONO", "OMONDI", "NJOROGE", "MUTHONI", "OCHIENG", "WEKESA", "BARASA", "NYAMBURA", "KIMANI",
  "GITAU", "ATIENO", "MUGO", "NDUNGU", "WAWERU", "KOECH", "ROTICH", "OWINO", "MAINA", "MUSYOKA",
];
const MOTHERS = ["MARY", "GRACE", "FAITH", "ANN", "JOYCE", "ESTHER", "MERCY", "LUCY", "JANE", "RUTH", "AGNES", "CAROLINE", "BEATRICE", "NAOMI", "DIANA", "WINNIE", "ELIZABETH", "SUSAN"];
const FATHERS = ["JOHN", "PETER", "JAMES", "DAVID", "JOSEPH", "SAMUEL", "DANIEL", "PAUL", "STEPHEN", "GEORGE", "MOSES", "CHARLES", "FRANCIS", "PATRICK"];
const MIDDLE = ["WANJIRU", "WAIRIMU", "NJOKI", "AKINYI", "ADHIAMBO", "MWIKALI", "KANINI", "NDUTA", "KIPLAGAT", "OUMA", "MUTISO", "GACHERU", "MUNENE", "KIBET"];
const YOUTH = [
  "Brian", "Kevin", "Ian", "Tevin", "Ryan", "Neema", "Imani", "Baraka", "Zawadi", "Amani", "Tumaini", "Joy",
  "Precious", "Mitchelle", "Clinton", "Elvis", "Stacy", "Natasha", "Trevor", "Sheila", "Gloria", "Abigail",
  "Hope", "Victor", "Allan", "Shantel", "Fidel", "Wendy", "Ivy", "Dennis", "Cynthia", "Sharon", "Collins", "Faith",
];

const title = (w: string) => w.charAt(0) + w.slice(1).toLowerCase();

type Family = {
  payerName: string;
  variant?: string; // a longer form the same person's statement sometimes shows
  phone: string;
  relationship: string;
  kids: number[]; // member indexes
};

type MemberSeed = { fullName: string; phone: string | null; familyIdx: number | null };

const membersSeed: MemberSeed[] = [];
const families: Family[] = [];

function addFamily(surname: string, parent: "mother" | "father", kidCount: number, overrides: Partial<Family> = {}) {
  const first = pick(parent === "mother" ? MOTHERS : FATHERS);
  const middle = pick(MIDDLE);
  const short = `${first} ${middle[0]} ${surname}`;
  const long = `${first} ${middle} ${surname}`;
  const fi = families.length;
  const kids: number[] = [];
  for (let k = 0; k < kidCount; k++) {
    let name: string;
    do name = `${pick(YOUTH)} ${title(surname)}`;
    while (membersSeed.some((m) => m.fullName === name));
    kids.push(membersSeed.length);
    membersSeed.push({ fullName: name, phone: chance(0.3) ? maskPhone() : null, familyIdx: fi });
  }
  families.push({
    payerName: chance(0.6) ? short : long,
    variant: chance(0.35) ? (chance(0.5) ? long : short) : undefined,
    phone: maskPhone(),
    relationship: parent,
    kids,
    ...overrides,
  });
  return fi;
}

// 40 families with 1-3 children each.
for (let i = 0; i < 40; i++) {
  addFamily(SURNAMES[i % SURNAMES.length]!, chance(0.65) ? "mother" : "father", pick([1, 1, 1, 2, 2, 3]));
}
// Edge case: two different payers both called "JOHN KAMAU" (told apart by phone).
const johnA = addFamily("KAMAU", "father", 2, { payerName: "JOHN KAMAU", variant: undefined });
const johnB = addFamily("KAMAU", "father", 1, { payerName: "JOHN KAMAU", variant: undefined });
// Edge case: the known "MARY W NJERI" with her long-form variant.
const mary = addFamily("NJERI", "mother", 2, { payerName: "MARY W NJERI", variant: "MARY WANJIRU NJERI" });
// Edge case: an aunt who sometimes pays for a niece (a second payer for the same member).
const auntOf = families[3]!;
const aunt: Family = { payerName: `ESTHER N ${auntOf.payerName.split(" ").at(-1)}`, phone: maskPhone(), relationship: "aunt", kids: [auntOf.kids[0]!] };
families.push(aunt);
// Youth who pay for themselves (older members with their own M-PESA).
const selfPayers = [membersSeed.length, membersSeed.length + 1];
membersSeed.push({ fullName: "Kelvin Odhiambo", phone: maskPhone(), familyIdx: null });
membersSeed.push({ fullName: "Lilian Chebet", phone: maskPhone(), familyIdx: null });
// Sponsors / well-wishers with no linked child: recorded as donations.
const SPONSORS = ["PETER MWANGI GITHINJI", "ROSE ATIENO OKELLO", "ST. ANDREWS MEN FELLOWSHIP"];

// ---------------------------------------------------------------- reference data

type PaymentRow = typeof s.payments.$inferInsert;
type AllocDraft = { memberIdx?: number; activityKey?: string; category: string; amount: number };
type Draft = {
  payment: Omit<PaymentRow, "accountId" | "payerId"> & { account: "till" | "general" | "cash" };
  allocations?: AllocDraft[]; // present => sorted
  payerKey?: string; // family index or "self:<memberIdx>" or "sponsor:<name>"
  transferTo?: Draft; // for Sales -> General transfers
  fee?: Draft;
  /** Optional spending: shrunk or dropped if the account cannot cover it at that moment. */
  discretionary?: boolean;
  /** A Send Money charge that belongs to this payment (dropped with it). */
  chargeFor?: Draft;
};
const drafts: Draft[] = [];

const CATEGORIES = [
  { slug: "sales", name: "Sales", kind: "income", perMember: false },
  { slug: "registration", name: "Registration", kind: "income", perMember: true },
  { slug: "activity", name: "Activity payment", kind: "income", perMember: true },
  { slug: "contribution", name: "Contribution", kind: "income", perMember: true },
  { slug: "donation", name: "Donation", kind: "income", perMember: false },
  { slug: "activity-costs", name: "Activity costs", kind: "expense", perMember: false },
  { slug: "snack-stock", name: "Snack stock", kind: "expense", perMember: false },
  { slug: "transport", name: "Transport", kind: "expense", perMember: false },
  { slug: "fees", name: "M-PESA fees", kind: "expense", perMember: false },
  { slug: "other-expense", name: "Other expenses", kind: "expense", perMember: false },
  { slug: "transfer", name: "Internal transfer", kind: "transfer", perMember: false },
] as const;

/** Activities placed relative to the anchor date: three finished, three still collecting. */
const ACTIVITIES = [
  { key: "easter", name: "Easter retreat", fee: 1_500, start: -250, end: -235, cost: 0.97 },
  { key: "hike", name: "Ngong Hills hike", fee: 500, start: -175, end: -165, cost: 0.95 },
  { key: "talent", name: "Talent show", fee: 300, start: -110, end: -98, cost: 0.9 },
  { key: "team", name: "Team building", fee: 500, start: -30, end: 11, cost: 0.9 },
  { key: "camp", name: "Youth camp", fee: 1_500, start: -40, end: 18, cost: 0.9 },
  { key: "xmas", name: "Christmas party", fee: 400, start: -14, end: 22, cost: 0.9 },
].map((a) => ({ ...a, startMs: anchorMs + a.start * DAY, endMs: anchorMs + a.end * DAY, open: a.end > 0 }));

// ---------------------------------------------------------------- generators

const lastDay = anchorMs; // today; no records after "now"
const nowMs = Date.now();
const cap = (d: Date) => (d.getTime() > nowMs ? new Date(nowMs - int(5, 90) * 60_000) : d);

function inPayment(
  account: "general" | "cash",
  when: Date,
  amount: number,
  sender: { name: string; phone: string | null },
  allocations: AllocDraft[] | undefined,
  payerKey?: string,
) {
  const w = cap(when);
  drafts.push({
    payment: {
      account,
      mpesaReceipt: account === "cash" ? cashReceipt() : receipt(w),
      occurredAt: w,
      direction: "in",
      amount,
      senderName: sender.name,
      senderPhoneMasked: account === "cash" ? null : sender.phone,
      rawDetails: account === "cash" ? "Cash received" : `Funds received from ${sender.name} ${sender.phone ?? ""}`.trim(),
      source: "seed",
      status: allocations ? "sorted" : "unsorted",
      sortedAt: allocations ? new Date(w.getTime() + int(1, 48) * 3600_000) : null,
    },
    allocations,
    payerKey,
  });
}

function outPayment(account: "general" | "till" | "cash", when: Date, amount: number, payee: string, category: string, details?: string, discretionary = account === "general") {
  const w = cap(when);
  const d: Draft = {
    payment: {
      account,
      mpesaReceipt: account === "cash" ? cashReceipt() : receipt(w),
      occurredAt: w,
      direction: "out",
      amount,
      senderName: payee,
      rawDetails: details ?? `Payment to ${payee}`,
      source: "seed",
      status: "sorted",
      sortedAt: w,
    },
    allocations: [{ category, amount }],
    discretionary,
  };
  drafts.push(d);
  return d;
}

/** Illustrative Send Money / withdrawal charges in shillings. */
const sendFee = (shillings: number) => (shillings <= 500 ? 7 : shillings <= 1_000 ? 13 : shillings <= 2_500 ? 29 : shillings <= 5_000 ? 52 : shillings <= 10_000 ? 87 : 105);

const senderOf = (f: Family, useVariant = false) => ({ name: useVariant && f.variant ? f.variant : f.payerName, phone: f.phone });

// 1. Till sales: many small snack sales, heavy after Sunday service and on Friday youth nights.
const tillByDay = new Map<number, number>();
for (let day = startMs; day <= lastDay; day += DAY) {
  const wd = weekday(day);
  const count = wd === 0 ? int(30, 55) : wd === 5 ? int(12, 24) : wd === 6 ? int(4, 12) : chance(0.35) ? int(0, 3) : 0;
  let total = 0;
  for (let i = 0; i < count; i++) {
    const amount = KSH(pick([10, 10, 20, 20, 20, 30, 30, 50, 50, 50, 70, 100]));
    const hour = wd === 0 ? int(11, 14) : wd === 5 ? int(17, 20) : int(10, 18);
    const w = cap(at(day, hour));
    total += amount;
    drafts.push({
      payment: {
        account: "till",
        mpesaReceipt: receipt(w),
        occurredAt: w,
        direction: "in",
        amount,
        senderName: `${pick(YOUTH).toUpperCase()} ${pick(SURNAMES)}`,
        senderPhoneMasked: maskPhone(),
        rawDetails: "Merchant Payment Received",
        source: "seed",
        status: "sorted",
        sortedAt: w,
      },
      allocations: [{ category: "sales", amount }],
    });
  }
  tillByDay.set(day, total);
}

// 2. Weekly Sales -> General transfer on Mondays, with the withdrawal fee as a cost.
let tillBalance = 0;
for (let day = startMs; day <= lastDay; day += DAY) {
  // The transfer runs at 09:00 Monday, before that day's sales, so only earlier takings count.
  if (weekday(day) === 1 && tillBalance >= KSH(500)) {
    const fee = KSH(sendFee(tillBalance / 100));
    const amount = Math.floor((tillBalance - fee) / KSH(100)) * KSH(100);
    if (amount <= 0) continue;
    const w = cap(at(day, 9));
    const from = outPayment("till", w, amount, "General line", "transfer", "Merchant withdrawal to General line");
    const feeD = outPayment("till", w, fee, "Safaricom", "fees", "Withdrawal charge");
    const to: Draft = {
      payment: {
        account: "general",
        mpesaReceipt: receipt(w),
        occurredAt: w,
        direction: "in",
        amount,
        senderName: "Sales Till",
        rawDetails: "Funds received from Sales Till",
        source: "seed",
        status: "sorted",
        sortedAt: w,
      },
      allocations: [{ category: "transfer", amount }],
    };
    drafts.push(to);
    from.transferTo = to;
    from.fee = feeD;
    tillBalance -= amount + fee;
  }
  tillBalance += tillByDay.get(day) ?? 0;
}

// 3. Registration (January drive, plus new joiners through the year).
const regFee = KSH(200);
const janStart = Date.UTC(new Date(anchorMs).getUTCFullYear(), 0, 3);
for (const f of families) {
  if (f.relationship === "aunt") continue;
  const day = Math.max(startMs, janStart <= lastDay - 20 * DAY ? janStart + int(0, 25) * DAY : startMs + int(0, 60) * DAY);
  if (chance(0.15)) {
    // Paid in cash at church.
    inPayment("cash", at(day, 12), regFee * f.kids.length, { name: f.payerName, phone: null },
      f.kids.map((k) => ({ memberIdx: k, category: "registration", amount: regFee })), String(families.indexOf(f)));
  } else {
    inPayment("general", at(day, int(7, 21)), regFee * f.kids.length, senderOf(f),
      f.kids.map((k) => ({ memberIdx: k, category: "registration", amount: regFee })), String(families.indexOf(f)));
  }
}
for (const m of selfPayers) {
  const name = membersSeed[m]!.fullName.toUpperCase();
  inPayment("general", at(janStart + int(0, 20) * DAY, 19), regFee, { name, phone: membersSeed[m]!.phone },
    [{ memberIdx: m, category: "registration", amount: regFee }], `self:${m}`);
}

// 4. Activity payments: full, instalments and occasional overpayments; open ones still collecting.
const UNSORTED_FROM = anchorMs - 4 * DAY; // recent payments land in the To sort inbox
type Pending = { when: Date; amount: number; sender: { name: string; phone: string | null }; allocations: AllocDraft[]; payerKey: string };
const pending: Pending[] = [];

for (const a of ACTIVITIES) {
  const fee = KSH(a.fee);
  for (let fi = 0; fi < families.length; fi++) {
    const f = families[fi]!;
    if (f.relationship === "aunt") continue;
    const going = f.kids.filter(() => chance(0.72));
    if (going.length === 0) continue;
    if (a.open && chance(0.42)) continue; // has not paid yet
    const windowEnd = Math.min(a.endMs - 2 * DAY, lastDay);
    const span = Math.max(1, Math.floor((windowEnd - a.startMs) / DAY));
    const total = fee * going.length;
    const instalments = a.fee >= 1_000 && chance(0.35) ? 2 : 1;
    let remaining = total;
    for (let p = 0; p < instalments; p++) {
      const amount = p === instalments - 1 ? remaining : Math.round(total / 2 / KSH(100)) * KSH(100);
      remaining -= amount;
      const day = a.startMs + int(0, span) * DAY;
      const when = at(day, int(6, 22));
      // Split the money across the children going, in the order the treasurer would enter them.
      const per = Math.floor(amount / going.length / 100) * 100;
      const allocs: AllocDraft[] = going.map((k, i) => ({
        memberIdx: k,
        activityKey: a.key,
        category: "activity",
        amount: i === going.length - 1 ? amount - per * (going.length - 1) : per,
      }));
      const sender = senderOf(f, chance(0.3));
      if (when.getTime() >= UNSORTED_FROM) pending.push({ when, amount, sender, allocations: allocs, payerKey: String(fi) });
      else inPayment("general", when, amount, sender, allocs, String(fi));
    }
  }
}

// 5. Monthly contributions (some families, Ksh 100-200 per child) and sponsor donations.
for (let m = 0; m < 12; m++) {
  const monthStart = Date.UTC(new Date(startMs).getUTCFullYear(), new Date(startMs).getUTCMonth() + m, 1);
  for (let fi = 0; fi < families.length; fi++) {
    const f = families[fi]!;
    if (f.relationship === "aunt" || !chance(0.28)) continue;
    const day = monthStart + int(0, 26) * DAY;
    if (day > lastDay) continue;
    const per = KSH(pick([100, 100, 150, 200]));
    const allocs = f.kids.map((k) => ({ memberIdx: k, category: "contribution", amount: per }));
    const when = at(day, int(7, 21));
    const sender = senderOf(f, chance(0.2));
    if (when.getTime() >= UNSORTED_FROM) pending.push({ when, amount: per * f.kids.length, sender, allocations: allocs, payerKey: String(fi) });
    else inPayment("general", when, per * f.kids.length, sender, allocs, String(fi));
  }
  if (chance(0.45)) {
    const day = monthStart + int(0, 26) * DAY;
    const name = pick(SPONSORS);
    const amount = KSH(pick([1_000, 2_000, 2_500, 5_000]));
    if (day <= UNSORTED_FROM) inPayment("general", at(day, int(8, 20)), amount, { name, phone: maskPhone() }, [{ category: "donation", amount }], `sponsor:${name}`);
  }
}

// 6. The aunt has paid for her niece once before (so she is remembered).
inPayment("general", at(anchorMs - 60 * DAY, 18), KSH(300), senderOf(aunt),
  [{ memberIdx: aunt.kids[0], category: "contribution", amount: KSH(300) }], String(families.indexOf(aunt)));

// 7. Expenses from the General line: snack stock, activity costs, transport, other.
// Snack stock is bought on Saturdays for roughly 65% of the past week's Till takings (the stock's cost).
let weekSales = 0;
for (let day = startMs; day <= lastDay; day += DAY) {
  weekSales += tillByDay.get(day) ?? 0;
  if (weekday(day) === 6) {
    const amt = Math.round((weekSales * (0.6 + rand() * 0.1)) / KSH(50)) * KSH(50);
    if (amt > 0) outPayment("general", at(day, int(9, 15)), amt, pick(["NAIVAS SUPERMARKET", "QUICKMART", "CARREFOUR"]), "snack-stock", "Buy Goods payment");
    weekSales = 0;
  }
}
for (const a of ACTIVITIES) {
  // Costs land shortly before each activity (only the ones that have already happened or are booked).
  const collected = drafts
    .filter((d) => d.allocations?.some((x) => x.activityKey === a.key))
    .reduce((s2, d) => s2 + d.payment.amount, 0);
  const deposit = Math.round((collected * a.cost) / 2 / KSH(100)) * KSH(100);
  if (deposit <= 0) continue;
  const venueDay = Math.min(a.startMs + 10 * DAY, lastDay - 3 * DAY);
  outPayment("general", at(venueDay, 10), deposit, `${a.name.toUpperCase()} VENUE`, "activity-costs", "Paybill payment");
  if (!a.open) {
    const t = outPayment("general", at(a.endMs - DAY, 8), deposit, "MATATU SACCO HIRE", "transport", "Send Money");
    outPayment("general", at(a.endMs - DAY, 8, 59), KSH(sendFee(deposit / 100)), "Safaricom", "fees", "Send Money charge", false).chargeFor = t;
  } else {
    const bus = Math.round(deposit / 2 / KSH(100)) * KSH(100);
    const busDay = anchorMs - int(2, 5) * DAY;
    const t = outPayment("general", at(busDay, 10), bus, "MATATU SACCO HIRE", "transport", "Send Money: bus deposit");
    outPayment("general", at(busDay, 10, 59), KSH(sendFee(bus / 100)), "Safaricom", "fees", "Send Money charge", false).chargeFor = t;
  }
}
// Running costs every month: welfare visits, Bible-study materials, outreach, printing.
const RUNNING = [
  { payee: "WELFARE VISIT", min: 20, max: 60 },
  { payee: "BOOKPOINT LTD", min: 15, max: 45 },
  { payee: "OUTREACH SUPPLIES", min: 25, max: 70 },
  { payee: "PRINT SHOP", min: 5, max: 15 },
];
for (let m = 0; m < 12; m++) {
  for (const r of RUNNING) {
    if (!chance(0.7)) continue;
    const day = Date.UTC(new Date(startMs).getUTCFullYear(), new Date(startMs).getUTCMonth() + m, int(3, 26));
    if (day < lastDay) outPayment("general", at(day, int(9, 17)), KSH(int(r.min, r.max) * 100), r.payee, "other-expense", "Buy Goods payment");
  }
}
// A one-off equipment purchase mid-year (sound system for youth service).
outPayment("general", at(startMs + 200 * DAY, 11), KSH(48_500), "SOUND & LIGHT ELECTRONICS", "other-expense", "Paybill: PA system");

// 8. The recent "To sort" inbox, with the edge cases from requirements §5.
const fam = (i: number) => families[i]!;
const teamFee = KSH(500);
const inbox: Pending[] = [
  // Known parent, Ksh 1,000 for two children at the Ksh 500 team-building fee.
  { when: at(anchorMs, 9, 14), amount: teamFee * 2, sender: senderOf(fam(mary)), allocations: [], payerKey: String(mary) },
  // The same parent, long form of her name, on another day.
  { when: at(anchorMs - 3 * DAY, 20, 5), amount: KSH(300), sender: senderOf(fam(mary), true), allocations: [], payerKey: String(mary) },
  // Two different JOHN KAMAUs.
  { when: at(anchorMs - DAY, 19, 40), amount: teamFee * 2, sender: senderOf(fam(johnA)), allocations: [], payerKey: String(johnA) },
  { when: at(anchorMs - 2 * DAY, 13, 22), amount: teamFee, sender: senderOf(fam(johnB)), allocations: [], payerKey: String(johnB) },
  // The aunt paying for her niece again.
  { when: at(anchorMs - 2 * DAY, 20, 11), amount: KSH(500), sender: senderOf(aunt), allocations: [], payerKey: String(families.indexOf(aunt)) },
  // A youth paying for themselves.
  { when: at(anchorMs - 4 * DAY, 21, 47), amount: KSH(1_500), sender: { name: membersSeed[selfPayers[0]!]!.fullName.toUpperCase(), phone: membersSeed[selfPayers[0]!]!.phone }, allocations: [], payerKey: `self:${selfPayers[0]}` },
  // A sender the system has never seen (the treasurer creates the member on the spot).
  { when: at(anchorMs - 5 * DAY, 7, 58), amount: KSH(200), sender: { name: "ANN W MUTHONI", phone: maskPhone() }, allocations: [], payerKey: "new" },
  // A well-wisher with no child: a donation.
  { when: at(anchorMs - 6 * DAY, 16, 30), amount: KSH(2_000), sender: { name: SPONSORS[0]!, phone: maskPhone() }, allocations: [], payerKey: `sponsor:${SPONSORS[0]}` },
  // Overpayment: Ksh 1,600 against a Ksh 1,500 camp fee.
  { when: at(anchorMs - 7 * DAY, 18, 2), amount: KSH(1_600), sender: senderOf(fam(5)), allocations: [], payerKey: "5" },
];
for (const p of [...pending, ...inbox]) inPayment("general", p.when, p.amount, p.sender, undefined, p.payerKey);

// ---------------------------------------------------------------- keep every balance >= 0

// Replay the year in time order. Optional spending that the account cannot cover at that moment
// is shrunk to what is available (keeping a small float), or dropped with its Send Money charge.
const OPENING = { till: 0, general: KSH(6_500), cash: KSH(1_200) } as const;
const RESERVE = KSH(300);
drafts.sort((a, b) => a.payment.occurredAt.getTime() - b.payment.occurredAt.getTime());
const balance: Record<string, number> = { ...OPENING };
const dropped = new Set<Draft>();
let shrunk = 0;
for (const d of drafts) {
  if (dropped.has(d)) continue;
  const acct = d.payment.account;
  if (d.payment.direction === "in") {
    balance[acct] = balance[acct]! + d.payment.amount;
    continue;
  }
  const charge = drafts.find((x) => x.chargeFor === d);
  const need = d.payment.amount + (charge?.payment.amount ?? 0);
  if (d.discretionary && balance[acct]! - need < RESERVE) {
    const available = Math.floor((balance[acct]! - RESERVE - (charge?.payment.amount ?? 0)) / KSH(100)) * KSH(100);
    if (available >= Math.max(KSH(500), d.payment.amount * 0.25)) {
      d.payment.amount = available;
      d.allocations = [{ ...d.allocations![0]!, amount: available }];
      shrunk++;
    } else {
      dropped.add(d);
      if (charge) dropped.add(charge);
      continue;
    }
  }
  balance[acct] = balance[acct]! - d.payment.amount;
}
for (let i = drafts.length - 1; i >= 0; i--) if (dropped.has(drafts[i]!)) drafts.splice(i, 1);
for (const [acct, b] of Object.entries(balance)) {
  if (b < 0) throw new Error(`Seed bug: ${acct} ends below zero`);
}
console.log(`Cash-flow pass: ${shrunk} expenses reduced, ${dropped.size} dropped to keep balances above zero.`);

// ---------------------------------------------------------------- write

const db = await getDb();

const existing = await db.select({ n: sql<number>`count(*)::int` }).from(s.payments);
if ((existing[0]?.n ?? 0) > 0) {
  console.error("The database already has payments. Run `npm run db:reset` first (local PGlite only).");
  await closeDb();
  process.exit(1);
}

const accountRows = await db
  .insert(s.accounts)
  .values([
    { slug: "till", name: "Sales Till", type: "till", detail: "Buy Goods · Till ••• 482", openingBalance: OPENING.till, openingDate: isoDate(startMs) },
    { slug: "general", name: "General line", type: "phone", detail: "Send Money · 07•• ••• 318", openingBalance: OPENING.general, openingDate: isoDate(startMs) },
    { slug: "cash", name: "Cash on hand", type: "cash", detail: "Entered manually", openingBalance: OPENING.cash, openingDate: isoDate(startMs) },
  ])
  .returning();
const accountId = Object.fromEntries(accountRows.map((a) => [a.slug, a.id])) as Record<string, number>;

const catRows = await db
  .insert(s.categories)
  .values(CATEGORIES.map((c, i) => ({ ...c, sortOrder: i })))
  .returning();
const categoryId = Object.fromEntries(catRows.map((c) => [c.slug, c.id])) as Record<string, number>;

const actRows = await db
  .insert(s.activities)
  .values(
    ACTIVITIES.map((a) => ({
      name: a.name,
      feePerMember: KSH(a.fee),
      startDate: isoDate(a.startMs),
      endDate: isoDate(a.endMs),
      status: a.open ? ("open" as const) : ("closed" as const),
    })),
  )
  .returning();
const activityId = Object.fromEntries(ACTIVITIES.map((a, i) => [a.key, actRows[i]!.id])) as Record<string, number>;

const memberRows = await db
  .insert(s.members)
  .values(membersSeed.map((m) => ({ fullName: m.fullName, phone: m.phone })))
  .returning();
const memberId = (idx: number) => memberRows[idx]!.id;

// Payers: one per family (+ self-paying youth + sponsors), created only if they have a sorted payment,
// so payers the treasurer has never confirmed stay unknown to the suggestion engine.
const sortedKeys = new Set(drafts.filter((d) => d.allocations && d.payerKey).map((d) => d.payerKey!));
const payerId = new Map<string, number>();
for (const key of sortedKeys) {
  let displayName: string, phone: string, variants: string[];
  if (key.startsWith("self:")) {
    const m = membersSeed[Number(key.slice(5))]!;
    displayName = m.fullName.toUpperCase();
    phone = m.phone ?? "";
    variants = [];
  } else if (key.startsWith("sponsor:")) {
    displayName = key.slice(8);
    phone = "";
    variants = [];
  } else {
    const f = families[Number(key)]!;
    displayName = f.payerName;
    phone = f.phone;
    // Only remember the variant if the treasurer has already confirmed a payment under it.
    variants = f.variant && drafts.some((d) => d.allocations && d.payment.senderName === f.variant) ? [normalizeName(f.variant)] : [];
  }
  const [row] = await db
    .insert(s.payers)
    .values({ displayName, normalizedName: normalizeName(displayName), phoneMasked: phone, nameVariants: variants })
    .returning();
  payerId.set(key, row!.id);
}

// Payments in time order, in batches.
drafts.sort((a, b) => a.payment.occurredAt.getTime() - b.payment.occurredAt.getTime());
const BATCH = 400;
const paymentIdOf = new Map<Draft, number>();
for (let i = 0; i < drafts.length; i += BATCH) {
  const chunk = drafts.slice(i, i + BATCH);
  const rows = await db
    .insert(s.payments)
    .values(
      chunk.map((d) => {
        const { account, ...p } = d.payment;
        return { ...p, accountId: accountId[account]!, payerId: d.allocations && d.payerKey ? (payerId.get(d.payerKey) ?? null) : null };
      }),
    )
    .returning({ id: s.payments.id });
  chunk.forEach((d, j) => paymentIdOf.set(d, rows[j]!.id));
}

const allocValues = drafts.flatMap((d) =>
  (d.allocations ?? []).map((a) => ({
    paymentId: paymentIdOf.get(d)!,
    memberId: a.memberIdx === undefined ? null : memberId(a.memberIdx),
    activityId: a.activityKey ? activityId[a.activityKey]! : null,
    categoryId: categoryId[a.category]!,
    amount: a.amount,
  })),
);
for (let i = 0; i < allocValues.length; i += BATCH) await db.insert(s.allocations).values(allocValues.slice(i, i + BATCH));

const transferValues = drafts
  .filter((d) => d.transferTo)
  .map((d) => ({
    fromPaymentId: paymentIdOf.get(d)!,
    toPaymentId: paymentIdOf.get(d.transferTo!)!,
    feePaymentId: d.fee ? paymentIdOf.get(d.fee)! : null,
    fee: d.fee?.payment.amount ?? 0,
  }));
if (transferValues.length) await db.insert(s.transfers).values(transferValues);

// Remembered payer -> member links, weighted by how often each was confirmed.
const links = new Map<string, { payerId: number; memberId: number; relationship: string | null; times: number; last: Date }>();
for (const d of drafts) {
  if (!d.allocations || !d.payerKey || !payerId.has(d.payerKey)) continue;
  const fam2 = /^\d+$/.test(d.payerKey) ? families[Number(d.payerKey)]! : null;
  for (const a of d.allocations) {
    if (a.memberIdx === undefined) continue;
    const key = `${d.payerKey}:${a.memberIdx}`;
    const l = links.get(key) ?? { payerId: payerId.get(d.payerKey)!, memberId: memberId(a.memberIdx), relationship: fam2?.relationship ?? (d.payerKey.startsWith("self:") ? "self" : null), times: 0, last: d.payment.occurredAt };
    l.times += 1;
    l.last = d.payment.occurredAt;
    links.set(key, l);
  }
}
const linkValues = [...links.values()].map((l) => ({ payerId: l.payerId, memberId: l.memberId, relationship: l.relationship, timesConfirmed: l.times, lastConfirmedAt: l.last }));
for (let i = 0; i < linkValues.length; i += BATCH) await db.insert(s.payerMembers).values(linkValues.slice(i, i + BATCH));

// ---------------------------------------------------------------- report

const sum = (pred: (d: Draft) => boolean, account: string) =>
  drafts.filter((d) => d.payment.account === account && pred(d)).reduce((t, d) => t + (d.payment.direction === "in" ? 1 : -1) * d.payment.amount, 0);
const opening = Object.fromEntries(accountRows.map((a) => [a.slug, a.openingBalance]));
const fmt = (c: number) => `Ksh ${(c / 100).toLocaleString("en-KE", { minimumFractionDigits: 2 })}`;

console.log(`Seeded ${ANCHOR} back to ${isoDate(startMs)}:`);
console.log(`  ${memberRows.length} members, ${payerId.size} known payers, ${linkValues.length} payer→member links`);
console.log(`  ${drafts.length} payments (${drafts.filter((d) => !d.allocations).length} unsorted), ${allocValues.length} allocations, ${transferValues.length} transfers`);
for (const slug of ["till", "general", "cash"]) console.log(`  ${slug.padEnd(8)} balance ${fmt(opening[slug]! + sum(() => true, slug))}`);

// Every sorted payment's allocations must add up to it.
const bad = drafts.filter((d) => d.allocations && d.allocations.reduce((t, a) => t + a.amount, 0) !== d.payment.amount);
if (bad.length) {
  console.error(`${bad.length} payments have allocations that do not add up.`);
  process.exitCode = 1;
}

await closeDb();
