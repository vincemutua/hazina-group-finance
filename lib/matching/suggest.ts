// Suggestion engine for the "To sort" inbox (docs/requirements.md §5).
//
// Pure functions, no database: lib/data/inbox.ts loads the facts, this file reasons over them.
// The engine only suggests. The treasurer always confirms.
//
//  1. Who sent it?   Recognise the payer from the M-PESA name (initials, spelling variants,
//                    remembered variants) plus the masked phone number. Two people with the
//                    same name and different phones are never merged automatically.
//  2. For whom?      The payer's remembered members, strongest link first. A sender whose name
//                    matches a member is offered as "paying for themselves".
//  3. What for?      Match the amount against what those members still owe on open activities
//                    (exact fits first, then instalments), the payer's own history, and
//                    sponsor patterns (donations).

import { compareNames, normalizeName, surname } from "@/lib/names";

export type Confidence = "high" | "medium" | "low";

export type PlanLine = {
  memberId: number | null;
  activityId: number | null;
  /** Category slug: activity | registration | contribution | donation. */
  category: string;
  amount: number; // cents
};

export type Plan = {
  key: string;
  label: string;
  reason: string;
  confidence: Confidence;
  lines: PlanLine[];
};

export type PayerFacts = {
  id: number;
  displayName: string;
  phoneMasked: string;
  nameVariants: string[];
  /** Remembered members, strongest first. */
  links: { memberId: number; timesConfirmed: number; relationship: string | null }[];
  /** Allocations of this payer's most recent sorted payment. */
  last: { amount: number; lines: PlanLine[] } | null;
  /** How often each category appears in this payer's sorted payments. */
  categoryCounts: Record<string, number>;
};

export type MemberFacts = { id: number; fullName: string };

export type ActivityFacts = {
  id: number;
  name: string;
  fee: number | null; // cents per member
  endDate: string; // YYYY-MM-DD
};

export type InboxContext = {
  members: MemberFacts[];
  openActivities: ActivityFacts[];
  /** Paid so far per `${memberId}:${activityId}`, in cents. */
  paid: Map<string, number>;
};

export type PayerMatch = "same" | "same-name-other-phone" | "same-phone-other-name";

export type PayerCandidate = {
  payerId: number;
  displayName: string;
  phoneMasked: string;
  match: PayerMatch;
  reason: string;
  memberIds: number[];
};

export type Suggestion = {
  candidates: PayerCandidate[];
  /** Pre-selected payer (a confident "same"), or null for "new payer". */
  selectedPayerId: number | null;
  /** Plans for each candidate payer id, and "new" when the sender is treated as a new payer. */
  plans: Record<string, Plan[]>;
  /** Members whose name matches the sender: they may be paying for themselves. */
  selfMemberIds: number[];
  /** Members sharing the sender's surname: a hint for new payers. */
  surnameMemberIds: number[];
};

// ---------------------------------------------------------------- 1. Who sent it?

const SAME_NAME = 0.75;

function phonesAgree(a: string, b: string): "match" | "differ" | "unknown" {
  const x = a.replace(/\s/g, "");
  const y = b.replace(/\s/g, "");
  if (!x || !y) return "unknown";
  return x === y ? "match" : "differ";
}

function nameScore(sender: string, payer: PayerFacts) {
  let best = { score: 0, covers: false };
  for (const n of [payer.displayName, ...payer.nameVariants]) {
    const m = compareNames(sender, n);
    if (m.covers && m.score > best.score) best = m;
  }
  return best;
}

export function findPayerCandidates(
  senderName: string,
  senderPhone: string,
  payers: PayerFacts[],
): PayerCandidate[] {
  const ranked: { rank: number; c: PayerCandidate }[] = [];
  for (const p of payers) {
    const name = nameScore(senderName, p);
    const sameName = name.covers && name.score >= SAME_NAME;
    const phone = phonesAgree(senderPhone, p.phoneMasked);
    const exactName = normalizeName(senderName) === normalizeName(p.displayName);
    const variant = !exactName && sameName;

    let match: PayerMatch | null = null;
    let reason = "";
    let rank = 0;
    if (sameName && phone === "match") {
      match = "same";
      rank = 3 + name.score;
      reason = variant ? `Same phone · name written differently before ("${p.displayName}")` : "Same name and phone";
    } else if (sameName && phone === "unknown") {
      match = "same";
      rank = 2 + name.score;
      reason = "Same name · no phone on record to compare";
    } else if (sameName && phone === "differ") {
      match = "same-name-other-phone";
      rank = 1 + name.score;
      reason = `Same name, different phone (${p.phoneMasked}): probably a different person`;
    } else if (phone === "match") {
      match = "same-phone-other-name";
      rank = 0.5 + name.score;
      reason = `Same phone, but the name on record is "${p.displayName}"`;
    }
    if (!match) continue;
    ranked.push({
      rank,
      c: {
        payerId: p.id,
        displayName: p.displayName,
        phoneMasked: p.phoneMasked,
        match,
        reason,
        memberIds: p.links.map((l) => l.memberId),
      },
    });
  }
  return ranked.sort((a, b) => b.rank - a.rank).slice(0, 4).map((r) => r.c);
}

// ---------------------------------------------------------------- 3. What for?

const MAX_MEMBERS = 4; // members considered per payer when searching combinations
const MAX_PIECES = 4; // member-activity pieces in one combination

type Owing = { memberId: number; activity: ActivityFacts; owing: number; paid: number };

function owingFor(memberIds: number[], ctx: InboxContext): Owing[] {
  const out: Owing[] = [];
  for (const memberId of memberIds) {
    for (const activity of ctx.openActivities) {
      if (!activity.fee) continue;
      const paid = ctx.paid.get(`${memberId}:${activity.id}`) ?? 0;
      if (paid < activity.fee) out.push({ memberId, activity, owing: activity.fee - paid, paid });
    }
  }
  return out;
}

const ksh = (cents: number) => `Ksh ${(cents / 100).toLocaleString("en-KE", { maximumFractionDigits: 0 })}`;

function names(ids: number[], ctx: InboxContext): string {
  const first = (id: number) => ctx.members.find((m) => m.id === id)?.fullName.split(" ")[0] ?? "member";
  const list = ids.map(first);
  return list.length <= 2 ? list.join(" & ") : `${list.slice(0, -1).join(", ")} & ${list.at(-1)}`;
}

/** Every combination of owing pieces that adds up to exactly `amount`. */
function exactFits(amount: number, pieces: Owing[]): Owing[][] {
  const fits: Owing[][] = [];
  const walk = (start: number, chosen: Owing[], total: number) => {
    if (total === amount && chosen.length) fits.push([...chosen]);
    if (total >= amount || chosen.length === MAX_PIECES) return;
    for (let i = start; i < pieces.length; i++) {
      chosen.push(pieces[i]);
      walk(i + 1, chosen, total + pieces[i].owing);
      chosen.pop();
    }
  };
  walk(0, [], 0);
  return fits;
}

/** Split `amount` across n lines in whole shillings; the first lines take any remainder. */
export function splitEvenly(amount: number, n: number): number[] {
  if (n <= 0) return [];
  const shillings = Math.floor(amount / 100);
  const cents = amount - shillings * 100;
  const base = Math.floor(shillings / n);
  const extra = shillings - base * n;
  return Array.from({ length: n }, (_, i) => (base + (i < extra ? 1 : 0)) * 100 + (i === 0 ? cents : 0));
}

function plansForMembers(
  amount: number,
  memberIds: number[],
  payer: PayerFacts | null,
  ctx: InboxContext,
  relation: "payer" | "self",
): Plan[] {
  const plans: (Plan & { score: number })[] = [];
  const members = memberIds.slice(0, MAX_MEMBERS);
  const pieces = owingFor(members, ctx);

  // a) Exact fits against what's still owed on open activities.
  const fits = exactFits(amount, pieces);
  const activitySets = new Map<string, number>(); // same activities, different members = ambiguous
  for (const fit of fits) {
    const key = [...new Set(fit.map((p) => p.activity.id))].sort().join(",");
    activitySets.set(key, (activitySets.get(key) ?? 0) + 1);
  }
  for (const fit of fits) {
    const activities = [...new Set(fit.map((p) => p.activity.id))];
    const fitMembers = [...new Set(fit.map((p) => p.memberId))];
    const ambiguous = (activitySets.get([...activities].sort().join(",")) ?? 0) > 1;
    let score = 0.9 - 0.12 * (activities.length - 1);
    if (fitMembers.length === members.length) score += 0.04; // pays for everyone they usually pay for
    if (fit.some((p) => p.paid > 0)) score += 0.02; // finishing a balance
    if (ambiguous) score -= 0.3;
    const label =
      activities.length === 1
        ? `${fit[0].activity.name} · ${names(fitMembers, ctx)}`
        : `${activities.length} activities · ${names(fitMembers, ctx)}`;
    const what = (p: Owing) => (p.paid > 0 ? `the ${ksh(p.owing)} balance` : `the ${ksh(p.owing)} fee`);
    const sameEach = fit.length > 1 && fit.every((p) => p.owing === fit[0].owing);
    const reason = ambiguous
      ? `Matches ${ksh(amount)} exactly, but more than one member could be the one. Pick who it's for.`
      : fit.length === 1
        ? `${names([fit[0].memberId], ctx)} still owes ${what(fit[0])}`
        : sameEach
          ? `Each still owes ${ksh(fit[0].owing)}: ${fit.length} × ${ksh(fit[0].owing)} = ${ksh(amount)}`
          : `Still owing: ${fit.map((p) => `${names([p.memberId], ctx)} ${ksh(p.owing)}`).join(", ")} = ${ksh(amount)}`;
    plans.push({
      key: `fit:${fit.map((p) => `${p.memberId}-${p.activity.id}`).join("|")}`,
      label,
      reason,
      score,
      confidence: "low",
      lines: fit.map((p) => ({ memberId: p.memberId, activityId: p.activity.id, category: "activity", amount: p.owing })),
    });
  }

  // b) Instalments: less than one member owes on an activity.
  if (!fits.length) {
    const partial = pieces.filter((p) => p.owing > amount);
    const continuing = partial.filter((p) => p.paid > 0);
    const pool = continuing.length ? continuing : members.length === 1 ? partial : [];
    for (const p of pool) {
      plans.push({
        key: `part:${p.memberId}-${p.activity.id}`,
        label: `Instalment · ${p.activity.name} · ${names([p.memberId], ctx)}`,
        reason: `${ksh(amount)} toward ${ksh(p.owing)} still owing${p.paid > 0 ? ` (${ksh(p.paid)} paid so far)` : ""}`,
        score: p.paid > 0 ? 0.62 : 0.5,
        confidence: "low",
        lines: [{ memberId: p.memberId, activityId: p.activity.id, category: "activity", amount }],
      });
    }
  }

  // c) The payer's own history.
  if (payer?.last) {
    const lastOpen = payer.last.lines.every(
      (l) => l.activityId == null || ctx.openActivities.some((a) => a.id === l.activityId),
    );
    if (payer.last.amount === amount && lastOpen) {
      plans.push({
        key: `last:${payer.id}`,
        label: "Same as last time",
        reason: `Their last ${ksh(amount)} payment was sorted this way`,
        score: 0.78,
        confidence: "low",
        lines: payer.last.lines,
      });
    }
  }
  if (payer && members.length) {
    const usual = Object.entries(payer.categoryCounts)
      .filter(([slug]) => slug === "contribution" || slug === "registration")
      .sort((a, b) => b[1] - a[1])[0];
    if (usual && usual[1] >= 2) {
      const amounts = splitEvenly(amount, members.length);
      const uneven = new Set(amounts).size > 1;
      const how = members.length === 1 ? "" : uneven ? ", split as evenly as possible (adjust if needed)" : ", split evenly";
      plans.push({
        key: `usual:${usual[0]}`,
        label: `${usual[0] === "contribution" ? "Contribution" : "Registration"} · ${names(members, ctx)}`,
        reason: `Their usual category (${usual[1]} times before)${how}`,
        score: 0.42,
        confidence: "low",
        lines: members.map((memberId, i) => ({ memberId, activityId: null, category: usual[0], amount: amounts[i] })),
      });
    }
  }

  // d) Sponsors and well-wishers: no members, and they give donations.
  if (relation === "payer" && payer && !payer.links.length) {
    const donations = payer.categoryCounts.donation ?? 0;
    plans.push({
      key: "donation",
      label: "Donation",
      reason: donations ? `Gives donations (${donations} before) and pays for no member` : "Pays for no member",
      score: donations ? 0.86 : 0.35,
      confidence: "low",
      lines: [{ memberId: null, activityId: null, category: "donation", amount }],
    });
  }

  // Strongest first, one plan per distinct set of lines, at most three.
  const seen = new Set<string>();
  return plans
    .sort((a, b) => b.score - a.score)
    .filter((p) => {
      const sig = p.lines
        .map((l) => `${l.memberId}:${l.activityId}:${l.category}:${l.amount}`)
        .sort()
        .join("|");
      if (seen.has(sig)) return false;
      seen.add(sig);
      return true;
    })
    .slice(0, 3)
    .map(({ score, ...p }) => ({ ...p, confidence: score >= 0.8 ? "high" : score >= 0.55 ? "medium" : "low" }));
}

// ---------------------------------------------------------------- Putting it together

export function suggest(
  payment: { senderName: string; senderPhone: string; amount: number },
  payers: PayerFacts[],
  ctx: InboxContext,
): Suggestion {
  const candidates = findPayerCandidates(payment.senderName, payment.senderPhone, payers);
  const top = candidates[0];
  const selectedPayerId = top?.match === "same" ? top.payerId : null;

  const selfMemberIds = ctx.members
    .filter((m) => {
      const r = compareNames(payment.senderName, m.fullName);
      return r.covers && r.score >= SAME_NAME;
    })
    .map((m) => m.id);
  const sn = surname(payment.senderName);
  const surnameMemberIds =
    sn.length >= 3 ? ctx.members.filter((m) => surname(m.fullName) === sn).map((m) => m.id).slice(0, 6) : [];

  const plans: Record<string, Plan[]> = {};
  for (const c of candidates) {
    const payer = payers.find((p) => p.id === c.payerId)!;
    const ids = payer.links.map((l) => l.memberId);
    let list = plansForMembers(payment.amount, ids, payer, ctx, "payer");
    // A payer can't be fully trusted as "the same person" unless the match itself is confident.
    if (c.match !== "same") list = list.map((p) => ({ ...p, confidence: "low" as const }));
    plans[c.payerId] = list;
  }
  plans.new = selfMemberIds.length
    ? plansForMembers(payment.amount, selfMemberIds, null, ctx, "self").map((p) => ({
        ...p,
        reason: `${p.reason} · sender's name matches this member`,
      }))
    : [];

  return { candidates, selectedPayerId, plans, selfMemberIds, surnameMemberIds };
}
