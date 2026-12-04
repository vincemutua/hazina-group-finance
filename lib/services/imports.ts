// Spreadsheet import (requirements §10.1d): one-off backfills of members, payers and past
// transactions. Every row goes through the same services as the forms, so the same rules apply
// (receipt required, duplicates refused, allocations add up, closed activities refused).
//
// Preview and import are one function: all rows run inside a transaction, each row in its own
// savepoint so one bad row doesn't hide the others. A preview always rolls back; an import
// commits only when every row is valid. Nothing is half-imported.

import type { Db } from "@/db/client";
import * as people from "@/lib/repositories/people";
import * as acts from "@/lib/repositories/activities";
import { maskPhone, normalizeName } from "@/lib/names";
import { TEMPLATES, type ImportKind } from "@/lib/import/templates";
import type { SheetRow } from "@/lib/import/read";
import { addPayerFor, createMember, linkPayer } from "./people";
import { KITTY_INCOME, recordPayment, type KittyIncome, type PaymentLine, type PaymentSource } from "./payments";
import { KITTY_EXPENSE, recordExpense, type Channel, type KittyExpense } from "./expenses";
import { ServiceError } from "./result";

export type ImportRowResult = { line: number; summary: string; error?: string };
export type ImportResult = { kind: ImportKind; saved: boolean; results: ImportRowResult[]; errors: number };

const ROLLBACK = Symbol("rollback");
const RELATIONSHIPS = ["parent", "guardian", "sibling", "other"] as const;
const IN_METHODS: PaymentSource[] = ["mpesa", "cash", "bank"];
const OUT_METHODS: Channel[] = ["send_money", "pochi", "paybill", "buy_goods", "cash"];
const ksh = (cents: number) => `Ksh ${(cents / 100).toLocaleString("en-KE", { maximumFractionDigits: 2 })}`;

export async function runImport(db: Db, kind: ImportKind, rows: SheetRow[], { save }: { save: boolean }, now = new Date()): Promise<ImportResult> {
  if (!rows.length) throw new ServiceError("The file has no rows under the header.", "file");
  const missing = TEMPLATES[kind].columns.filter((c) => c.required && !(c.key in rows[0]!.values)).map((c) => c.label);
  if (missing.length) throw new ServiceError(`This isn't the ${TEMPLATES[kind].title.toLowerCase()} template: the ${missing.join(", ")} column${missing.length > 1 ? "s are" : " is"} missing.`, "file");

  const results: ImportRowResult[] = [];
  let saved = false;
  try {
    await db.transaction(async (outer) => {
      const tx = outer as unknown as Db;
      const ctx = await context(tx);
      for (const row of rows) {
        let summary = `Row ${row.line}`;
        try {
          await tx.transaction(async (sp) => {
            summary = await importRow(sp as unknown as Db, kind, row.values, ctx, now);
          });
          results.push({ line: row.line, summary });
        } catch (e) {
          const error = e instanceof ServiceError ? e.message : "This row couldn't be saved.";
          if (!(e instanceof ServiceError)) console.error(`[import] ${kind} row ${row.line}:`, e);
          results.push({ line: row.line, summary: describe(kind, row.values), error });
        }
      }
      if (!save || results.some((r) => r.error)) throw ROLLBACK;
      saved = true;
    });
  } catch (e) {
    if (e !== ROLLBACK) throw e;
  }
  return { kind, saved, results, errors: results.filter((r) => r.error).length };
}

/** Activities by name, loaded once per import. */
async function context(db: Db) {
  const list = await acts.allActivities(db);
  return { activityByName: new Map(list.map((a) => [normalizeName(a.name), a])) };
}
type Ctx = Awaited<ReturnType<typeof context>>;

function describe(kind: ImportKind, v: Record<string, string>) {
  if (kind === "members") return v.full_name || "(no name)";
  if (kind === "payers") return `${v.payer_name || "(no name)"} → ${v.members || "?"}`;
  return [v.date, v.direction, v.amount && `Ksh ${v.amount}`, v.name].filter(Boolean).join(" · ") || "(empty)";
}

async function importRow(db: Db, kind: ImportKind, v: Record<string, string>, ctx: Ctx, now: Date): Promise<string> {
  if (kind === "members") return importMember(db, v);
  if (kind === "payers") return importPayer(db, v);
  return importTransaction(db, v, ctx, now);
}

async function memberNamed(db: Db, name: string) {
  const m = await people.memberByExactName(db, normalizeName(name));
  if (!m) throw new ServiceError(`Unknown member "${name}". Check the spelling, or import them in the members file first.`);
  return m;
}

const listOf = (s: string | undefined) => (s ?? "").split(/[;\n]+/).map((x) => x.trim()).filter(Boolean);

async function importMember(db: Db, v: Record<string, string>) {
  const fullName = v.full_name ?? "";
  if (fullName.trim().length < 2) throw new ServiceError("full_name is empty.");
  if (await people.memberByExactName(db, normalizeName(fullName))) throw new ServiceError(`${fullName} is already a member.`);
  const self = /^(y|yes|true|1)$/i.test(v.pays_for_self ?? "");
  const m = await createMember(db, {
    fullName,
    phone: v.phone || null,
    paysForSelf: self ? { name: v.mpesa_name || fullName, phone: v.phone || null } : undefined,
  });
  return `${m.fullName}${self ? " · pays for self" : ""}`;
}

async function importPayer(db: Db, v: Record<string, string>) {
  const name = (v.payer_name ?? "").trim();
  if (name.length < 2) throw new ServiceError("payer_name is empty.");
  const names = listOf(v.members);
  if (!names.length) throw new ServiceError("List the members they pay for under members, separated by ;");
  const memberIds = [];
  for (const n of names) memberIds.push((await memberNamed(db, n)).id);
  const rel = ((v.relationship || "other").toLowerCase()) as (typeof RELATIONSHIPS)[number];
  if (!RELATIONSHIPS.includes(rel)) throw new ServiceError(`relationship must be ${RELATIONSHIPS.join(", ")}.`);
  const existing = await people.payerByIdentity(db, normalizeName(name), v.phone ? maskPhone(v.phone) : "");
  if (existing) await linkPayer(db, existing.id, memberIds, rel);
  else await addPayerFor(db, { name, phone: v.phone || null, relationship: rel, memberIds });
  return `${name.toUpperCase()} pays for ${names.join(", ")}`;
}

/** "2026-11-07", "07/11/2026" or "7/11/26" (day first) + "17:57" -> a moment in East Africa Time. */
function when(date: string, time: string): Date {
  const d = date.trim();
  let y: number, m: number, day: number;
  const iso = d.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
  const dmy = d.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2}|\d{4})$/);
  if (iso) [y, m, day] = [Number(iso[1]), Number(iso[2]), Number(iso[3])];
  else if (dmy) [day, m, y] = [Number(dmy[1]), Number(dmy[2]), dmy[3]!.length === 2 ? 2000 + Number(dmy[3]) : Number(dmy[3])];
  else throw new ServiceError(`date "${date}" isn't a date. Use 2026-11-07 or 07/11/2026.`);
  const t = (time || "12:00").trim().match(/^(\d{1,2}):(\d{2})$/);
  if (!t) throw new ServiceError(`time "${time}" isn't a time. Use 24-hour, e.g. 17:57.`);
  const pad = (n: number) => String(n).padStart(2, "0");
  const local = `${y}-${pad(m)}-${pad(day)}T${pad(Number(t[1]))}:${t[2]}`;
  const at = new Date(`${local}:00+03:00`);
  // JavaScript rolls 31 Feb over to 3 Mar: read the moment back and make sure it is the same day and time.
  const back = Number.isNaN(at.getTime()) ? "" : new Date(at.getTime() + 3 * 3_600_000).toISOString().slice(0, 16);
  if (back !== local) throw new ServiceError(`"${[date, time].filter(Boolean).join(" ")}" isn't a valid date and time.`);
  return at;
}

function shillings(raw: string | undefined, label: string): number | null {
  const s = (raw ?? "").replace(/[,\s]|ksh/gi, "");
  if (!s) return null;
  if (!/^\d+(\.\d{1,2})?$/.test(s)) throw new ServiceError(`${label} "${raw}" isn't an amount in shillings.`);
  return Math.round(Number(s) * 100);
}

async function importTransaction(db: Db, v: Record<string, string>, ctx: Ctx, now: Date): Promise<string> {
  const occurredAt = when(v.date ?? "", v.time ?? "");
  const direction = (v.direction ?? "").toLowerCase();
  const method = (v.method ?? "").toLowerCase().replace(/[\s-]+/g, "_");
  const amount = shillings(v.amount, "amount");
  if (!amount) throw new ServiceError("amount is empty.");
  const name = v.name ?? "";
  const forText = (v.for ?? "").trim();
  const kitty = /^kitty$/i.test(forText);
  const activity = forText && !kitty ? ctx.activityByName.get(normalizeName(forText)) : undefined;
  if (forText && !kitty && !activity) throw new ServiceError(`No activity is called "${forText}". Use an activity's exact name, or kitty.`);
  const category = (v.category ?? "").toLowerCase();
  const common = { occurredAt, receipt: v.receipt || null, amount, note: v.note || null, entrySource: "csv_import" as const };

  if (direction === "in") {
    if (!IN_METHODS.includes(method as PaymentSource)) throw new ServiceError(`method for money in must be ${IN_METHODS.join(", ")}.`);
    const source = method as PaymentSource;
    let lines: PaymentLine[] | undefined;
    let what = "waits in To sort";
    if (source === "bank") {
      if (!forText) throw new ServiceError("Say what the church support is for under for: an activity, or kitty.");
      lines = [activity ? { activityId: activity.id, amount } : { kittyCategory: "church-support", amount }];
      what = activity ? `support for ${activity.name}` : "church support to the kitty";
    } else if (activity) {
      const names = listOf(v.members);
      if (!names.length) throw new ServiceError(`List the member(s) this ${activity.name} payment covers under members.`);
      if (amount % names.length) throw new ServiceError(`${ksh(amount)} doesn't split equally between ${names.length} members. Put uneven splits on separate rows.`);
      lines = [];
      for (const n of names) lines.push({ memberId: (await memberNamed(db, n)).id, activityId: activity.id, amount: amount / names.length });
      what = `${activity.name} for ${names.join(", ")}`;
    } else if (kitty) {
      const c = (category || "donation") as KittyIncome;
      if (!KITTY_INCOME.includes(c) || c === "church-support") throw new ServiceError("category for money into the kitty must be donation or other-income.");
      lines = [{ kittyCategory: c, amount }];
      what = `kitty (${c})`;
    }
    await recordPayment(db, { ...common, source, payerName: name, phone: v.phone || null, lines }, now);
    return `In · ${ksh(amount)} from ${name.toUpperCase()} · ${what}`;
  }

  if (direction === "out") {
    if (!OUT_METHODS.includes(method as Channel)) throw new ServiceError(`method for money out must be ${OUT_METHODS.join(", ")}.`);
    const fee = shillings(v.fee, "fee");
    const base = { ...common, channel: method as Channel, payeeName: name, payeeNumber: v.phone || null, fee };
    if (activity) {
      let serviceId: number | null = null;
      if (v.service) {
        const s = (await acts.servicesOf(db, activity.id)).find((x) => normalizeName(x.name) === normalizeName(v.service!));
        if (!s) throw new ServiceError(`${activity.name} has no budget line called "${v.service}".`);
        serviceId = s.id;
      }
      await recordExpense(db, { ...base, activityId: activity.id, serviceId }, now);
      return `Out · ${ksh(amount)} to ${name.toUpperCase()} · ${activity.name}${v.service ? ` (${v.service})` : ""}`;
    }
    if (!kitty) throw new ServiceError("Say what money out was for under for: an activity's name, or kitty.");
    if (!KITTY_EXPENSE.includes(category as KittyExpense)) throw new ServiceError(`category for kitty spending must be ${KITTY_EXPENSE.join(", ")}.`);
    await recordExpense(db, { ...base, kittyCategory: category as KittyExpense }, now);
    return `Out · ${ksh(amount)} to ${name.toUpperCase()} · kitty (${category})`;
  }
  throw new ServiceError("direction must be in or out.");
}
