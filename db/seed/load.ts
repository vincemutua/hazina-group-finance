// Loads the demo scenario (requirements §10.2) into a database through the same services the
// app's forms use, so every business rule is applied. Shared by `npm run seed` (db/seed/index.mts)
// and the Reset demo action. Repeatable: fixed dates and a fixed random seed for receipt numbers,
// so every load gives the same books. Call it inside one transaction: it clears the records first.

import type { Db } from "../client";
import * as scenario from "./data/scenario";
import { createMember, registerPayer, linkPayer } from "../../lib/services/people";
import { createActivity, addExpectedParticipants, expectRegisteredMembers, closeActivity, activityStatus } from "../../lib/services/activities";
import { recordPayment } from "../../lib/services/payments";
import { recordExpense, recordCashDeposit } from "../../lib/services/expenses";
import { clearForDemo, markDemo } from "../../lib/services/demo";

const KSH = (shillings: number) => Math.round(shillings * 100);
/** "2026-01-05 19:12" in East Africa Time. */
const eat = (at: string) => new Date(`${at.replace(" ", "T")}:00+03:00`);
/** The moment the treasurer records an event: an hour after it happened (keeps runs identical). */
const recordedAt = (at: string) => new Date(eat(at).getTime() + 3_600_000);

// ---- Receipt numbers: M-PESA shape (year letter, month letter, 8 characters), fixed seed.
function rng(seed: number) {
  let state = seed;
  return function rand() {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const ALNUM = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789";
function receiptMaker(rand: () => number) {
  return function receipt(at: Date) {
    const local = new Date(at.getTime() + 3 * 3_600_000);
    let code = "QRSTUVWXYZ"[(local.getUTCFullYear() - 2022) % 10]! + "ABCDEFGHIJKL"[local.getUTCMonth()]!;
    for (let i = 0; i < 8; i++) code += ALNUM[Math.floor(rand() * 36)];
    return code;
  };
}

/** Replace every record with the demo scenario. */
export async function loadDemo(db: Db) {
  const receipt = receiptMaker(rng(2026));
  await clearForDemo(db);

  // ---- People
  const memberId = new Map<string, number>();
  const payerOf = new Map<string, { id: number; name: string; phone: string }>();
  const selfBy = new Map(scenario.selfPayers.map((s) => [s.member, s]));
  for (const [key, fullName] of Object.entries(scenario.members)) {
    const self = selfBy.get(key);
    const m = await createMember(db, { fullName, paysForSelf: self ? { name: self.mpesaName, phone: self.phone } : undefined });
    memberId.set(key, m.id);
    if (self) payerOf.set(key, { id: m.payerId!, name: self.mpesaName, phone: self.phone });
  }
  const idOf = (key: string) => {
    const id = memberId.get(key);
    if (!id) throw new Error(`Scenario: unknown member "${key}"`);
    return id;
  };
  for (const g of scenario.guardians) {
    const payer = await registerPayer(db, { name: g.mpesaName, phone: g.phone });
    await linkPayer(db, payer.id, g.members.map(idOf), g.relationship);
    payerOf.set(g.key, { id: payer.id, name: g.mpesaName, phone: g.phone });
  }

  // ---- Activities (fees suggested from the budget where none is given)
  const activityId = new Map<string, number>();
  for (const a of scenario.activities) {
    const created = await createActivity(
      db,
      {
        kind: a.kind,
        name: a.name,
        venue: a.venue ?? null,
        activityDate: a.activityDate,
        collectionStart: a.collectionStart,
        deadline: a.deadline,
        feePerMember: a.fee != null ? KSH(a.fee) : null,
        expectedHeadcount: a.expectedHeadcount ?? null,
        churchSupportAmount: KSH(a.churchSupport ?? 0),
        services: (a.services ?? []).map((s) => ({ name: s.name, basis: s.basis, plannedAmount: KSH(s.amount), note: s.note ?? null, supplier: s.supplier ?? null })),
      },
      eat(`${a.collectionStart} 08:00`),
    );
    activityId.set(a.key, created.activityId);
  }
  const actOf = (key: string) => {
    const id = activityId.get(key);
    if (!id) throw new Error(`Scenario: unknown activity "${key}"`);
    return id;
  };

  // ---- The year, in order
  const cashIds = new Map<string, number>();
  const count = { payments: 0, unsorted: 0, expenses: 0, deposits: 0 };

  for (const e of scenario.events) {
    switch (e.type) {
      case "payment": {
        const at = eat(e.at);
        const known = typeof e.from === "string" ? payerOf.get(e.from) : null;
        if (typeof e.from === "string" && !known) throw new Error(`Scenario: unknown payer "${e.from}"`);
        const sender = known ?? (e.from as { name: string; phone?: string });
        const lines = e.for?.map((f, _i, all) => {
          const amount = KSH(f.amount ?? e.amount / all.length);
          if ("member" in f) return { memberId: idOf(f.member), activityId: actOf(f.activity), amount };
          return f.activity ? { activityId: actOf(f.activity), amount } : { kittyCategory: f.kitty, amount };
        });
        const { transactionId } = await recordPayment(
          db,
          {
            source: e.source,
            occurredAt: at,
            receipt: e.source === "cash" ? null : receipt(at),
            payerName: sender.name,
            phone: sender.phone ?? null,
            amount: KSH(e.amount),
            note: e.note ?? null,
            payerId: known?.id ?? null,
            lines,
          },
          recordedAt(e.at),
        );
        if (e.id) cashIds.set(e.id, transactionId);
        count.payments++;
        if (!lines) count.unsorted++;
        break;
      }
      case "expense": {
        const at = eat(e.at);
        const base = {
          channel: e.channel,
          occurredAt: at,
          receipt: e.channel === "cash" ? null : receipt(at),
          payeeName: e.payee,
          payeeNumber: e.number ?? null,
          amount: KSH(e.amount),
          fee: e.fee ? KSH(e.fee) : null,
          note: e.note ?? null,
        };
        if (e.activity) {
          const status = await activityStatus(db, actOf(e.activity));
          const service = e.service ? status!.budget.find((b) => b.name === e.service) : undefined;
          if (e.service && !service) throw new Error(`Scenario: ${e.activity} has no "${e.service}" budget line`);
          await recordExpense(db, { ...base, activityId: actOf(e.activity), serviceId: service?.id ?? null }, recordedAt(e.at));
        } else {
          await recordExpense(db, { ...base, kittyCategory: e.kitty! }, recordedAt(e.at));
        }
        count.expenses++;
        break;
      }
      case "deposit": {
        const at = eat(e.at);
        const covers = e.covers.map((id) => {
          const t = cashIds.get(id);
          if (!t) throw new Error(`Scenario: deposit covers unknown cash entry "${id}"`);
          return t;
        });
        await recordCashDeposit(db, { occurredAt: at, receipt: receipt(at), amount: KSH(e.amount), cashTransactionIds: covers }, recordedAt(e.at));
        count.deposits++;
        break;
      }
      case "close":
        await closeActivity(db, actOf(e.activity), eat(e.at));
        break;
      case "expect":
        if (e.members === "registered") await expectRegisteredMembers(db, actOf(e.activity));
        else await addExpectedParticipants(db, actOf(e.activity), e.members.map(idOf));
        break;
    }
  }

  await markDemo(db, new Date("2026-12-03T08:00:00+03:00"));
  return { members: memberId.size, guardians: scenario.guardians.length, activities: scenario.activities.length, count, activityIds: [...activityId.values()] };
}
