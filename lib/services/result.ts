// How services report a refusal the treasurer should see, and how callers turn it into a result.
//
// Services throw ServiceError for business-rule refusals ("the amounts must add up").
// Server actions wrap calls in `attempt` to return { ok: false, error } to the form; the seed
// calls services directly, so any refusal stops it loudly.

export class ServiceError extends Error {
  constructor(
    message: string,
    readonly field?: string,
  ) {
    super(message);
    this.name = "ServiceError";
  }
}

export type Result<T extends object = object> = ({ ok: true } & T) | { ok: false; error: string; field?: string };

export async function attempt<T extends object>(what: string, run: () => Promise<T>): Promise<Result<T>> {
  try {
    return { ok: true, ...(await run()) };
  } catch (e) {
    if (e instanceof ServiceError) return { ok: false, error: e.message, field: e.field };
    console.error(`${what} failed`, e);
    return { ok: false, error: "Couldn't save. Check your connection and try again." };
  }
}

/** Money must be a whole, positive number of cents. */
export function requireAmount(amount: number, field = "amount", label = "The amount") {
  if (!Number.isInteger(amount) || amount <= 0) throw new ServiceError(`${label} must be more than zero.`, field);
  if (amount > 100_000_000_00) throw new ServiceError(`${label} is too large.`, field);
}

/** Refuse dates more than 10 minutes in the future (clock drift between phone and server). */
export function requireNotFuture(at: Date, now: Date, field = "occurredAt") {
  if (Number.isNaN(at.getTime())) throw new ServiceError("That date isn't valid.", field);
  if (at.getTime() > now.getTime() + 10 * 60_000) throw new ServiceError("The date is in the future.", field);
}

const RECEIPT = /^[A-Z0-9]{10}$/;

/** M-PESA receipt codes are 10 letters and digits. Checked when given (see requireReceipt). */
export function cleanReceipt(receipt: string | null | undefined, field = "receipt"): string | null {
  const r = (receipt ?? "").trim().toUpperCase();
  if (!r) return null;
  if (!RECEIPT.test(r)) throw new ServiceError("An M-PESA receipt is 10 letters and digits, e.g. TLC4H2X9QZ.", field);
  return r;
}

/** §10.1b: every M-PESA entry needs its receipt number, so the same payment can't be recorded twice. */
export function requireReceipt(receipt: string | null | undefined, field = "receipt"): string {
  const r = cleanReceipt(receipt, field);
  if (!r) throw new ServiceError("Enter the M-PESA receipt number (e.g. TLC4H2X9QZ). It stops the same transaction being recorded twice.", field);
  return r;
}

/** §10.1b: refuse a duplicate and say which entry is already there. */
export function alreadyRecorded(
  receipt: string,
  existing: { occurredAt: Date; amount: number; counterpartyName: string | null; direction: "in" | "out"; status: string },
  field = "receipt",
): ServiceError {
  const when = new Intl.DateTimeFormat("en-KE", { timeZone: "Africa/Nairobi", day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit" }).format(existing.occurredAt);
  const ksh = `Ksh ${(existing.amount / 100).toLocaleString("en-KE", { maximumFractionDigits: 2 })}`;
  const who = existing.counterpartyName ? ` ${existing.direction === "in" ? "from" : "to"} ${existing.counterpartyName}` : "";
  const where = existing.status === "unsorted" ? " It's waiting in To sort." : existing.status === "not_group" ? " It's marked Not group." : "";
  return new ServiceError(`Already recorded: ${receipt}, ${ksh}${who} on ${when}.${where}`, field);
}

/** How an entry got into Hazina (§8). */
export type EntrySource = "manual" | "sms_paste" | "csv_import";
