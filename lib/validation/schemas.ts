// The form rules (requirements v4 §12: react-hook-form + zod). The same schemas run in the
// browser for instant feedback and again on the server before anything is saved. Rules that
// need the database (duplicates, full payments, closed events) live in lib/services.

import { z } from "zod";
import { toCents } from "@/lib/format";

/** Shillings as typed ("1,200" or "1200.50") → cents. */
export const shillings = (label = "the amount") =>
  z
    .string()
    .trim()
    .min(1, `Enter ${label}.`)
    .transform((s, ctx) => {
      const c = toCents(s);
      if (c == null) {
        ctx.addIssue({ code: "custom", message: `Enter ${label} in shillings, e.g. 1,200.` });
        return z.NEVER;
      }
      if (c > 100_000_000_00) {
        ctx.addIssue({ code: "custom", message: `${label[0]!.toUpperCase()}${label.slice(1)} is too large.` });
        return z.NEVER;
      }
      return c;
    });

const positiveShillings = (label?: string) => shillings(label).refine((c) => c > 0, "Must be more than zero.");

/** An optional amount: empty means zero. */
const optionalShillings = (label: string) =>
  z
    .string()
    .trim()
    .transform((s, ctx) => {
      if (!s) return 0;
      const c = toCents(s);
      if (c == null) {
        ctx.addIssue({ code: "custom", message: `Enter ${label} in shillings.` });
        return z.NEVER;
      }
      return c;
    });

export const MPESA_REF = /^[A-Z0-9]{10}$/;
const refRule = "An M-PESA reference is 10 letters and numbers, e.g. TLC4H2X9QZ.";

const dateTime = z.string().regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/, "Pick the date and time.");
const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Pick a date.");
const id = z.coerce.number().int().positive();

export const PURPOSES = ["registration", "event", "collection", "donation", "church"] as const;
export type Purpose = (typeof PURPOSES)[number];
export const PURPOSE_LABEL: Record<Purpose, string> = {
  registration: "Registration",
  event: "Event",
  collection: "Collection",
  donation: "Donation",
  church: "Church support",
};
/** Purposes that are paid for members (one share each). */
export const MEMBER_PURPOSES: Purpose[] = ["registration", "event", "collection"];

export const ROLES = ["member", "patron", "matron"] as const;
export type Role = (typeof ROLES)[number];
export const ROLE_LABEL: Record<Role, string> = { member: "Member", patron: "Patron", matron: "Matron" };

/** Money in (§3). */
export const moneyInSchema = z
  .object({
    method: z.enum(["mpesa", "cash"]),
    mpesaRef: z.string().trim().toUpperCase().optional().default(""),
    payerName: z.string().trim().min(2, "Enter who paid.").max(80, "Keep the name under 80 characters."),
    phoneMasked: z.string().trim().max(20).optional().default(""),
    amount: positiveShillings(),
    paidAt: dateTime,
    thirdParty: z.boolean(),
    purpose: z.enum(PURPOSES, { error: "Choose what it's for." }),
    eventId: z.union([id, z.literal("")]).optional(),
    /** Existing people the payment covers. */
    memberIds: z.array(id).default([]),
    /** New people to add, by name, with the role chosen for them. */
    newMembers: z.array(z.string().trim().min(2, "Enter the new member's name.").max(80)).default([]),
    newRole: z.enum(ROLES).default("member"),
    note: z.string().trim().max(300).optional().default(""),
  })
  .superRefine((v, ctx) => {
    if (v.method === "mpesa" && !MPESA_REF.test(v.mpesaRef)) ctx.addIssue({ code: "custom", path: ["mpesaRef"], message: refRule });
    const needsEvent = v.purpose === "registration" || v.purpose === "event" || v.purpose === "collection";
    if (needsEvent && !v.eventId) ctx.addIssue({ code: "custom", path: ["eventId"], message: `Choose the ${v.purpose === "registration" ? "registration" : v.purpose}.` });
    const people = v.memberIds.length + v.newMembers.length;
    if (MEMBER_PURPOSES.includes(v.purpose)) {
      if (!v.thirdParty && people !== 1) ctx.addIssue({ code: "custom", path: ["memberIds"], message: "Confirm the member who paid." });
      if (v.thirdParty && people < 1) ctx.addIssue({ code: "custom", path: ["memberIds"], message: "Pick the member(s) this payment covers." });
    }
    if (v.purpose === "church" && people > 0) ctx.addIssue({ code: "custom", path: ["memberIds"], message: "Church support isn't for particular members." });
  });
export type MoneyInForm = z.input<typeof moneyInSchema>;
export type MoneyInValues = z.output<typeof moneyInSchema>;

export const breakdownRowSchema = z.object({
  item: z.string().trim().min(2, "Name the item, e.g. Transport.").max(40),
  provider: z.string().trim().max(80).optional().default(""),
  amount: positiveShillings(),
});

/** Money out (§4). */
export const moneyOutSchema = z
  .object({
    method: z.enum(["mpesa", "cash"]),
    mpesaRef: z.string().trim().toUpperCase().optional().default(""),
    recipientName: z.string().trim().min(2, "Enter who was paid.").max(80),
    phoneMasked: z.string().trim().max(20).optional().default(""),
    amount: positiveShillings(),
    fee: optionalShillings("the M-PESA charge"),
    paidAt: dateTime,
    throughPerson: z.boolean(),
    /** Paid direct: what the provider was paid for. */
    item: z.string().trim().max(40).optional().default(""),
    /** Paid through a person: what it paid for (can be added later). */
    breakdown: z.array(breakdownRowSchema).default([]),
    eventId: z.union([id, z.literal("")]).optional(),
    note: z.string().trim().max(300).optional().default(""),
  })
  .superRefine((v, ctx) => {
    if (v.method === "mpesa" && !MPESA_REF.test(v.mpesaRef)) ctx.addIssue({ code: "custom", path: ["mpesaRef"], message: refRule });
    if (!v.throughPerson && v.item.length < 2) ctx.addIssue({ code: "custom", path: ["item"], message: "What was it for? e.g. Transport." });
    const sum = v.breakdown.reduce((s, r) => s + r.amount, 0);
    if (v.throughPerson && sum > v.amount) ctx.addIssue({ code: "custom", path: ["breakdown"], message: "The breakdown adds up to more than was sent." });
  });
export type MoneyOutForm = z.input<typeof moneyOutSchema>;
export type MoneyOutValues = z.output<typeof moneyOutSchema>;

export const breakdownSchema = z.object({ rows: z.array(breakdownRowSchema) });
export type BreakdownForm = z.input<typeof breakdownSchema>;

/** The planned budget for an event: item and amount per row. */
export const budgetSchema = z.object({
  rows: z.array(z.object({ item: z.string().trim().min(2, "Name the item, e.g. Transport.").max(40), amount: positiveShillings() })).max(30),
});
export type BudgetForm = z.input<typeof budgetSchema>;

/** Adding or editing an event or collection (§6.1). */
export const eventSchema = z.object({
  type: z.enum(["event", "collection"]),
  name: z.string().trim().min(2, "Give it a name.").max(80),
  venue: z.string().trim().max(80).optional().default(""),
  eventDate: day,
  amountPerPerson: shillings("the amount per person"),
});
export type EventForm = z.input<typeof eventSchema>;
export type EventValues = z.output<typeof eventSchema>;

export const registrationSchema = z.object({
  year: z.coerce.number().int().min(2020).max(2100),
  amountPerPerson: positiveShillings("the registration fee"),
});
export type RegistrationForm = z.input<typeof registrationSchema>;

export const postponeSchema = z.object({ eventDate: day });

/** A person (§7). */
export const personSchema = z.object({
  fullName: z.string().trim().min(2, "Enter the full name.").max(80),
  role: z.enum(ROLES),
  phoneMasked: z.string().trim().max(20).optional().default(""),
});
export type PersonForm = z.input<typeof personSchema>;

/** The real M-PESA balance, typed in from the M-PESA app or the last SMS (§8). */
export const balanceCheckSchema = z.object({
  month: z.string().regex(/^\d{4}-\d{2}$/),
  actualBalance: shillings("the M-PESA balance"),
  note: z.string().trim().max(200).optional().default(""),
});
export type BalanceCheckForm = z.input<typeof balanceCheckSchema>;

export const openingBalanceSchema = z.object({ amount: shillings("the starting balance") });

export const depositSchema = z.object({
  paymentIds: z.array(id).min(1, "Tick the cash you deposited."),
  depositedAt: dateTime,
  mpesaRef: z
    .string()
    .trim()
    .toUpperCase()
    .optional()
    .default("")
    .refine((r) => !r || MPESA_REF.test(r), refRule),
});
