// Reads M-PESA confirmation SMS pasted by the treasurer (requirements §3, §4) and pulls out
// what it can: receipt, amount, name, masked phone, date and time, direction, transaction type,
// charge and the new balance. Safaricom's wording varies, so every field is optional and the
// form shows the result for the treasurer to check. Nothing is saved from here.
//
// Wordings handled (names and numbers below are invented):
//   received      "TLC4H2X9QZ Confirmed.You have received Ksh1,000.00 from JANE WANJIKU 0712***678 on 2/12/26 at 9:14 AM New M-PESA balance is Ksh1,346.48."
//   bank transfer the same "received … from", when the sender is a bank (KCB, EQUITY BULK…)
//   send money    "TLC7K2M1AB Confirmed. Ksh1,700.00 sent to PETER OTIENO 0712345678 on 2/12/26 at 3:05 PM. New M-PESA balance is Ksh… Transaction cost, Ksh23.00."
//   paybill       "TLC2B3C4DE Confirmed. Ksh2,000.00 sent to KPLC PREPAID for account 12345 on 2/12/26 at 8:00 AM …"
//   buy goods     "TLC9P0Q1RS Confirmed. Ksh500.00 paid to NAIVAS SUPERMARKET. on 2/12/26 at 1:00 PM.New M-PESA balance is …"
//   pochi         "sent to NAME on …" with no phone number and no account (a Pochi la Biashara hides the number)
//   deposit       "TLD1E2F3GH Confirmed. On 2/12/26 at 3:00 PM Give Ksh2,000.00 cash to JOY SHOP New M-PESA balance is …"
// Anything else is "unknown": the form falls back to manual entry and keeps the text as a note.
// Wordings still to confirm with real (anonymised) messages: the bank transfer and the cash deposit.

import { maskPhone } from "@/lib/names";

export type SmsKind = "received" | "bank_transfer" | "send_money" | "pochi" | "paybill" | "buy_goods" | "deposit" | "unknown";

export type ParsedSms = {
  kind: SmsKind;
  /** The message as pasted (whitespace tidied), kept as a note when it can't be read. */
  text: string;
  receipt?: string;
  direction?: "in" | "out";
  amount?: number; // cents
  party?: string;
  phone?: string; // masked, 07xx***xxx
  /** Paybill account number ("for account 12345"). */
  account?: string;
  occurredAt?: string; // "YYYY-MM-DDTHH:mm", East Africa Time
  fee?: number; // cents
  /** "New M-PESA balance is …": the balance right after this transaction. */
  balance?: number; // cents
};

export const SMS_KIND_LABEL: Record<SmsKind, string> = {
  received: "Money received",
  bank_transfer: "Bank transfer in",
  send_money: "Send Money",
  pochi: "Pochi payment",
  paybill: "Paybill",
  buy_goods: "Buy Goods",
  deposit: "Cash deposit",
  unknown: "Not recognised",
};

const money = (s: string) => Math.round(Number(s.replace(/,/g, "")) * 100);
const MONEY = String.raw`Ksh\s?([\d,]+(?:\.\d{1,2})?)`;
const PHONE = String.raw`((?:\+?254|0)[17][\d*]{8})`;
/** Senders that make a "received" message a bank transfer (usually the church's support). */
const BANK = /\b(BANK|KCB|EQUITY|CO-?OP(?:ERATIVE)?|NCBA|ABSA|STANBIC|STANDARD CHARTERED|FAMILY|I&M|DTB|DIAMOND TRUST|SIDIAN|PRIME|CREDIT BANK|BULK ACCOUNT)\b/i;

function cleanParty(raw: string): string {
  return raw
    .replace(/[.\s]+$/, "")
    .replace(/\s{2,}/g, " ")
    .trim();
}

/** Split a paste of several messages into one string per message (each starts "<receipt> Confirmed"). */
export function splitMessages(text: string): string[] {
  const t = text.replace(/\r/g, "").trim();
  if (!t) return [];
  const parts = t.split(/(?=\b[A-Z0-9]{10}\s*Confirmed)/i).map((p) => p.replace(/\s+/g, " ").trim()).filter(Boolean);
  // Text before the first receipt (a stray line) is joined to the first message rather than lost.
  return parts.length > 1 && !/^[A-Z0-9]{10}\s*Confirmed/i.test(parts[0]!) ? [`${parts[0]} ${parts[1]}`, ...parts.slice(2)] : parts;
}

export function parseMpesaSms(text: string): ParsedSms {
  const t = text.replace(/\s+/g, " ").trim();
  const out: ParsedSms = { kind: "unknown", text: t };
  if (!t) return out;

  const receipt = t.match(/\b([A-Z0-9]{10})\b\s*Confirmed/i);
  if (receipt) out.receipt = receipt[1]!.toUpperCase();

  // Received: "received Ksh1,000.00 from NAME 0742... on" or "Ksh50.00 received from 2547*** NAME."
  const received =
    t.match(new RegExp(`received\\s+${MONEY}\\s+from\\s+(.+?)\\s+${PHONE}?\\s*on\\s`, "i")) ??
    t.match(new RegExp(`${MONEY}\\s+received\\s+from\\s+${PHONE}?\\s*(.+?)(?:\\.\\s|\\s+New\\s|$)`, "i"));
  // Paybill: "Ksh2,000.00 sent to NAME for account 12345 on"
  const paybill = t.match(new RegExp(`${MONEY}\\s+sent\\s+to\\s+(.+?)\\s+for\\s+account\\s+(\\S+?)\\.?\\s+on\\s`, "i"));
  // Send Money / Pochi: "Ksh1,700.00 sent to NAME 0712... on" (Pochi: no phone)
  const sent = t.match(new RegExp(`${MONEY}\\s+sent\\s+to\\s+(.+?)\\s*${PHONE}?\\s*\\.?\\s*on\\s`, "i"));
  // Buy Goods: "Ksh500.00 paid to NAME. on"
  const paid = t.match(new RegExp(`${MONEY}\\s+paid\\s+to\\s+(.+?)\\s*\\.?\\s*on\\s`, "i"));
  // Deposit at an agent: "Give Ksh2,000.00 cash to AGENT New M-PESA balance"
  const deposit = t.match(new RegExp(`Give\\s+${MONEY}\\s+cash\\s+to\\s+(.+?)(?:\\s+New\\s+M-?PESA|\\.\\s|$)`, "i"));

  if (deposit) {
    out.kind = "deposit";
    out.direction = "in";
    out.amount = money(deposit[1]!);
    out.party = cleanParty(deposit[2]!);
  } else if (received) {
    out.direction = "in";
    out.amount = money(received[1]!);
    // The two received patterns capture name and phone in different orders.
    const [a, b] = [received[2], received[3]];
    const phoneFirst = a && /^(?:\+?254|0)[17]/.test(a);
    const name = phoneFirst ? b : a;
    const phone = phoneFirst ? a : b;
    if (name) out.party = cleanParty(name);
    if (phone) out.phone = maskPhone(phone);
    out.kind = out.party && BANK.test(out.party) ? "bank_transfer" : "received";
  } else if (paybill) {
    out.kind = "paybill";
    out.direction = "out";
    out.amount = money(paybill[1]!);
    out.party = cleanParty(paybill[2]!);
    out.account = paybill[3]!.replace(/[.,]+$/, "");
  } else if (sent) {
    out.direction = "out";
    out.amount = money(sent[1]!);
    out.party = cleanParty(sent[2]!);
    if (sent[3]) out.phone = maskPhone(sent[3]);
    out.kind = sent[3] ? "send_money" : "pochi";
  } else if (paid) {
    out.kind = "buy_goods";
    out.direction = "out";
    out.amount = money(paid[1]!);
    out.party = cleanParty(paid[2]!);
  } else {
    const any = t.match(new RegExp(MONEY, "i"));
    if (any) out.amount = money(any[1]!);
  }

  // "on 2/12/26 at 9:14 AM" (day/month/year, East Africa Time)
  const when = t.match(/\bon\s+(\d{1,2})\/(\d{1,2})\/(\d{2,4})\s+at\s+(\d{1,2}):(\d{2})\s*([AP]M)/i);
  if (when) {
    const [, d, m, y, h, min, ap] = when;
    const year = y!.length === 2 ? 2000 + Number(y) : Number(y);
    let hour = Number(h) % 12;
    if (ap!.toUpperCase() === "PM") hour += 12;
    const pad = (n: number | string) => String(n).padStart(2, "0");
    if (Number(m) >= 1 && Number(m) <= 12 && Number(d) >= 1 && Number(d) <= 31) {
      out.occurredAt = `${year}-${pad(m!)}-${pad(d!)}T${pad(hour)}:${pad(min!)}`;
    }
  }

  const fee = t.match(new RegExp(`Transaction cost,?\\s*${MONEY}`, "i"));
  if (fee) out.fee = money(fee[1]!);
  const balance = t.match(new RegExp(`New\\s+M-?PESA\\s+balance\\s+is\\s+${MONEY}`, "i"));
  if (balance) out.balance = money(balance[1]!);

  return out;
}

/** One entry per pasted message. */
export function parseMessages(text: string): ParsedSms[] {
  return splitMessages(text).map(parseMpesaSms);
}
