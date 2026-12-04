// Reports (requirements §11 phase 5): the monthly meeting report, the activity report and the
// handover report. Every figure comes from the same services the app uses (getKitty,
// activityStatus, kittyHistory), so a report always agrees with the screens.
//
// Each report checks itself: opening + money in − money out = closing. Transfers between the
// group's own accounts (cash deposited to the wallet) are neither income nor spending, so they
// are listed apart and cancel out.

import type { Db } from "@/db/client";
import * as acts from "@/lib/repositories/activities";
import * as rep from "@/lib/repositories/reports";
import { accountBalances, unsortedOutTotal } from "@/lib/repositories/transactions";
import { eatDate, eatMidnight, monthStart } from "@/lib/data/time";
import { activityStatus } from "./activities";
import { monthBalance } from "./balance";
import { getKitty, kittyHistory } from "./kitty";
import { ServiceError } from "./result";

const TRANSFER_TYPES = new Set(["cash_deposit", "pochi_movement", "fuliza"]);

type Tx = Awaited<ReturnType<typeof rep.transactionsBetween>>[number];
type Alloc = Awaited<ReturnType<typeof rep.allocationsFor>>[number];

export type ReportLine = {
  id: number;
  at: string;
  account: string;
  receipt: string | null;
  direction: "in" | "out";
  amount: number;
  who: string;
  /** What it was for, in words ("Team Building 2026 · Jane Wanjiku", "Welfare and gifts"). */
  purpose: string;
  kind: "in" | "out" | "transfer";
  unsorted: boolean;
  late: boolean;
  note: string | null;
};

export type Total = { label: string; amount: number };

/** Words for one allocation. */
function purposeOf(a: Alloc, direction: "in" | "out") {
  if (a.activity) {
    if (direction === "in") return a.member ? `${a.activity} · ${a.member}` : `${a.activity} · ${a.category}`;
    if (a.categorySlug === "refund") return `${a.activity} · refund${a.member ? ` to ${a.member}` : ""}`;
    return `${a.activity} · ${a.service ?? (a.categorySlug === "fees" ? "M-PESA charges" : "Other costs")}`;
  }
  return a.category;
}

/** Words for a transaction's allocations: members of the same activity are listed together. */
function describe(list: Alloc[], direction: "in" | "out") {
  const parts = new Map<string, string[]>();
  for (const a of list) {
    if (a.activity && direction === "in" && a.member) {
      const names = parts.get(a.activity) ?? [];
      parts.set(a.activity, [...names, a.member]);
    } else parts.set(purposeOf(a, direction), []);
  }
  return [...parts].map(([head, names]) => (names.length ? `${head} · ${names.join(", ")}` : head)).join("; ");
}

/** The line a total groups by: the activity and what kind of money, or the kitty category. */
function groupOf(a: Alloc, direction: "in" | "out") {
  if (a.activity) {
    if (direction === "in") return a.categorySlug === "church-support" ? `${a.activity} · church support` : a.activity;
    if (a.categorySlug === "refund") return `${a.activity} · refunds`;
    return `${a.activity} · ${a.service ?? (a.categorySlug === "fees" ? "M-PESA charges" : "Other costs")}`;
  }
  return a.categorySlug === "church-support" ? "Church support (kitty)" : a.category;
}

function addTo(map: Map<string, number>, key: string, amount: number) {
  map.set(key, (map.get(key) ?? 0) + amount);
}
const sorted = (map: Map<string, number>): Total[] => [...map].map(([label, amount]) => ({ label, amount })).sort((a, b) => b.amount - a.amount);
const sum = (t: { amount: number }[]) => t.reduce((s, x) => s + x.amount, 0);

/** Every transaction in [from, to) in words, and money in / out grouped by purpose. */
async function movements(db: Db, from: Date, to: Date) {
  const txs = await rep.transactionsBetween(db, from, to);
  const allocs = await rep.allocationsFor(db, txs.map((t) => t.id));
  const byTx = new Map<number, Alloc[]>();
  for (const a of allocs) byTx.set(a.transactionId, [...(byTx.get(a.transactionId) ?? []), a]);

  const into = new Map<string, number>();
  const out = new Map<string, number>();
  let transfersIn = 0;
  let transfersOut = 0;
  const lines: ReportLine[] = txs.map((t: Tx) => {
    const list = byTx.get(t.id) ?? [];
    const transfer = TRANSFER_TYPES.has(t.type) || (list.length > 0 && list.every((a) => a.categoryKind === "transfer"));
    const unsorted = t.status === "unsorted";
    if (transfer) {
      if (t.direction === "in") transfersIn += t.amount;
      else transfersOut += t.amount;
    } else {
      const target = t.direction === "in" ? into : out;
      if (unsorted || !list.length) addTo(target, "Not yet sorted", t.amount);
      // Anything an allocation doesn't cover (never, if the rules held) still counts.
      for (const a of list) addTo(target, groupOf(a, t.direction), a.amount);
      const rest = list.length ? t.amount - sum(list) : 0;
      if (rest !== 0) addTo(target, "Not yet sorted", rest);
    }
    return {
      id: t.id,
      at: t.occurredAt.toISOString(),
      account: t.account,
      receipt: t.receipt,
      direction: t.direction,
      amount: t.amount,
      who: t.counterparty ?? (t.account === "cash" ? "Cash" : "Unknown"),
      purpose: transfer
        ? t.type === "cash_deposit"
          ? t.direction === "in"
            ? "Cash deposited to the group wallet"
            : "Cash taken to deposit"
          : "Movement within the wallet"
        : unsorted || !list.length
          ? "Not yet sorted"
          : t.type === "fee"
            ? `M-PESA charge${list[0]?.activity ? ` · ${list[0].activity}` : ""}`
            : describe(list, t.direction),
      kind: transfer ? "transfer" : t.direction,
      unsorted,
      late: list.some((a) => a.isLate),
      note: t.note,
    };
  });
  const moneyIn = sorted(into);
  const moneyOut = sorted(out);
  return { lines, allocs, moneyIn, moneyOut, totalIn: sum(moneyIn), totalOut: sum(moneyOut), transfersIn, transfersOut };
}

/** "2026-11" -> the month's bounds in East Africa Time. */
export function monthBounds(month: string) {
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) throw new ServiceError("Pick a month (YYYY-MM).");
  const first = `${month}-01`;
  return { first, from: eatMidnight(first), to: eatMidnight(monthStart(first, 1)), lastDay: eatDate(new Date(eatMidnight(monthStart(first, 1)).getTime() - 1)) };
}

/** The monthly report for the leaders' meeting: summary on page one, every transaction after. */
export async function monthlyReport(db: Db, month: string, now = new Date()) {
  const { first, from, to, lastDay } = monthBounds(month);
  if (from > now) throw new ServiceError("That month hasn't started yet.");
  // In steps, not all at once: each of these runs several queries (connection limit, db/client.ts).
  const [opening, closing] = await Promise.all([getKitty(db, from), getKitty(db, to)]);
  const { allocs, ...money } = await movements(db, from, to);
  const history = await kittyHistory(db);

  // The month's balance check: opening + in − out (+ transfers, which net to zero) = closing.
  const difference = closing.total - (opening.total + money.totalIn - money.totalOut + money.transfersIn - money.transfersOut);

  // Kitty: what moved in and out of it this month, then the change in spending not yet sorted;
  // anything else is the change in advances to open activities, settled when they close.
  // The opening balance is already in the opening figure, so it isn't a move.
  const kittyMoves = history.entries.filter((e) => e.at && e.kind !== "opening" && e.at >= from.toISOString() && e.at < to.toISOString()).reverse();
  const kittyNet = kittyMoves.reduce((s, e) => s + (e.direction === "in" ? e.amount : -e.amount), 0);
  const [unsortedOutAtStart, unsortedOutAtEnd] = await Promise.all([unsortedOutTotal(db, from), unsortedOutTotal(db, to)]);
  const unsortedOutChange = -(unsortedOutAtEnd - unsortedOutAtStart);
  const advancesChange = closing.kitty - opening.kitty - kittyNet - unsortedOutChange;

  // Activities: those still open at the end of the month, and those closed during it.
  const relevant = (await acts.allActivities(db)).filter(
    (a) => a.collectionStart <= lastDay && (a.status === "open" || (a.closedAt != null && a.closedAt >= from)),
  );
  const collectedThisMonth = new Map<string, number>();
  const spentThisMonth = new Map<string, number>();
  const dirOf = new Map(money.lines.map((l) => [l.id, l.direction]));
  for (const a of allocs) if (a.activityId && a.categoryKind !== "transfer") addTo(dirOf.get(a.transactionId) === "in" ? collectedThisMonth : spentThisMonth, String(a.activityId), a.amount);
  const activities = [];
  for (const a of relevant) {
    const s = await activityStatus(db, a.id, now); // one at a time: each runs several queries
    if (!s) continue;
    activities.push({
      id: a.id,
      name: a.name,
      phase: s.phase,
      deadline: a.deadline,
      closedThisMonth: a.closedAt != null && a.closedAt >= from && a.closedAt < to,
      resultToKitty: a.resultToKitty,
      collected: s.collected,
      expected: s.expected,
      spent: s.spent,
      collectedThisMonth: collectedThisMonth.get(String(a.id)) ?? 0,
      spentThisMonth: spentThisMonth.get(String(a.id)) ?? 0,
      participants: s.participants.filter((p) => p.standing !== "withdrawn").length,
      paid: s.participants.filter((p) => p.standing === "paid" || p.standing === "late").length,
      owing: s.participants.filter((p) => p.standing === "partial" || p.standing === "not_paid").length,
    });
  }

  const [unsorted, cash] = await Promise.all([rep.unsortedPayments(db), rep.undepositedCash(db)]);
  return {
    month,
    first,
    lastDay,
    preparedOn: eatDate(now),
    current: to > now,
    opening,
    closing,
    ...money,
    difference,
    // §10.1c: the real M-PESA balance (and cash count) typed in this month, against Hazina's.
    balance: await monthBalance(db, { from, to }),
    kitty: { opening: opening.kitty, closing: closing.kitty, moves: kittyMoves, advancesChange, unsortedOutChange },
    activities,
    attention: {
      unsortedCount: unsorted.length,
      unsortedAmount: sum(unsorted),
      cashCount: cash.length,
      cashAmount: sum(cash),
    },
  };
}

export type MonthlyReport = Awaited<ReturnType<typeof monthlyReport>>;

/** One activity: who paid, collected vs expected, budget vs actual, every payment and cost. */
export async function activityReport(db: Db, id: number, now = new Date()) {
  const s = await activityStatus(db, id, now);
  if (!s) return null;
  const money = await rep.activityMoney(db, id);
  const payments = money.filter((m) => m.direction === "in");
  const costs = money.filter((m) => m.direction === "out");
  return {
    preparedOn: eatDate(now),
    status: s,
    payments,
    costs,
    result: s.activity.status === "closed" ? (s.activity.resultToKitty ?? 0) : s.surplus,
    // Check: what's listed adds up to the totals.
    difference: s.collected - sum(payments) + (s.spent - sum(costs)),
  };
}

export type ActivityReport = NonNullable<Awaited<ReturnType<typeof activityReport>>>;

/**
 * The handover report: everything a new treasurer needs to take over today: where the money
 * is, what's held for which activity, who still owes, what's unsorted or undeposited, and this
 * year's kitty.
 */
export async function handoverReport(db: Db, now = new Date()) {
  const today = eatDate(now);
  const year = today.slice(0, 4);
  const history = await kittyHistory(db);
  const [accounts, unsorted, cash, people, list] = await Promise.all([
    accountBalances(db),
    rep.unsortedPayments(db),
    rep.undepositedCash(db),
    rep.peopleCounts(db),
    acts.allActivities(db),
  ]);
  const open = [];
  const closedThisYear = [];
  for (const a of list) {
    if (a.status === "closed") {
      if (a.closedAt && eatDate(a.closedAt).startsWith(year)) closedThisYear.push({ id: a.id, name: a.name, closedOn: eatDate(a.closedAt), result: a.resultToKitty ?? 0 });
      continue;
    }
    const s = await activityStatus(db, a.id, now); // one at a time: each runs several queries
    if (!s) continue;
    open.push({
      id: a.id,
      name: a.name,
      phase: s.phase,
      deadline: a.deadline,
      fee: a.feePerMember,
      collected: s.collected,
      expected: s.expected,
      spent: s.spent,
      held: Math.max(0, s.collected - s.spent),
      owing: s.participants
        .filter((p) => p.standing === "partial" || p.standing === "not_paid")
        .map((p) => ({ name: p.name, paid: p.paid, balance: p.balance })),
    });
  }
  const yearEntries = history.entries.filter((e) => e.at && e.kind !== "opening" && eatDate(new Date(e.at)).startsWith(year));
  return {
    preparedOn: today,
    year,
    position: history.position,
    accounts,
    open,
    closedThisYear,
    kittyYear: {
      in: yearEntries.filter((e) => e.direction === "in").reduce((s, e) => s + e.amount, 0),
      out: yearEntries.filter((e) => e.direction === "out").reduce((s, e) => s + e.amount, 0),
    },
    unsorted,
    cash,
    people,
    difference: history.difference,
  };
}

export type HandoverReport = Awaited<ReturnType<typeof handoverReport>>;

/** Months that have a report: from the first transaction's month to this month, newest first. */
export async function reportMonths(db: Db, now = new Date()) {
  const { first } = await rep.transactionSpan(db);
  const thisMonth = eatDate(now).slice(0, 7);
  if (!first) return [thisMonth];
  const months: string[] = [];
  for (let m = `${eatDate(first).slice(0, 7)}-01`; m.slice(0, 7) <= thisMonth; m = monthStart(m, 1)) months.push(m.slice(0, 7));
  return months.reverse();
}
