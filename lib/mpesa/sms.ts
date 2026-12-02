// Reads an M-PESA confirmation SMS pasted by the treasurer and pulls out what it can.
// Safaricom's wording varies by transaction type, so every field is optional and the
// form shows the result for the treasurer to check. Nothing is saved from here.
//
// Handles, for example:
//   "TLC4H2X9QZ Confirmed.You have received Ksh1,000.00 from MARY W NJERI 0742123520 on 2/12/26 at 9:14 AM New M-PESA balance is ..."
//   "TLC7K2M1AB Confirmed. Ksh1,700.00 sent to MATATU SACCO HIRE 0712345678 on 2/12/26 at 3:05 PM. New M-PESA balance is Ksh... Transaction cost, Ksh23.00."
//   "TLC9P0Q1RS Confirmed. Ksh500.00 paid to NAIVAS SUPERMARKET. on 2/12/26 at 1:00 PM.New M-PESA balance is ... Transaction cost, Ksh0.00."
//   "TLC2B3C4DE Confirmed. Ksh2,000.00 sent to KPLC PREPAID for account 12345 on 2/12/26 at 8:00 AM ..."
//   "TLC5F6G7HI Confirmed. on 2/12/26 at 9:14 AM Ksh50.00 received from 254742***520 MARY NJERI. New Account balance is ..."

import { maskPhone } from "@/lib/names";

export type ParsedSms = {
  receipt?: string;
  direction?: "in" | "out";
  amount?: number; // cents
  party?: string;
  phone?: string; // masked, 07xx***xxx
  occurredAt?: string; // "YYYY-MM-DDTHH:mm", East Africa Time
  fee?: number; // cents
};

const money = (s: string) => Math.round(Number(s.replace(/,/g, "")) * 100);
const MONEY = String.raw`Ksh\s?([\d,]+(?:\.\d{1,2})?)`;
const PHONE = String.raw`((?:\+?254|0)[17][\d*]{8})`;

function cleanParty(raw: string): string {
  return raw
    .replace(/\s+for account\s+.*$/i, "")
    .replace(/[.\s]+$/, "")
    .replace(/\s{2,}/g, " ")
    .trim();
}

export function parseMpesaSms(text: string): ParsedSms {
  const t = text.replace(/\s+/g, " ").trim();
  if (!t) return {};
  const out: ParsedSms = {};

  const receipt = t.match(/\b([A-Z0-9]{10})\b\s*Confirmed/i);
  if (receipt) out.receipt = receipt[1].toUpperCase();

  // Received: "received Ksh1,000.00 from NAME 0742..." or "Ksh50.00 received from 2547*** NAME."
  const received =
    t.match(new RegExp(`received\\s+${MONEY}\\s+from\\s+(.+?)\\s+${PHONE}?\\s*on\\s`, "i")) ??
    t.match(new RegExp(`${MONEY}\\s+received\\s+from\\s+${PHONE}?\\s*(.+?)(?:\\.\\s|\\s+New\\s|$)`, "i"));
  // Sent / paid: "Ksh1,700.00 sent to NAME 0712... on" / "Ksh500.00 paid to NAME. on"
  const sent = t.match(new RegExp(`${MONEY}\\s+(?:sent|paid)\\s+to\\s+(.+?)\\s*${PHONE}?\\s*\\.?\\s*on\\s`, "i"));

  if (received) {
    out.direction = "in";
    out.amount = money(received[1]);
    // The two received patterns capture name and phone in different orders.
    const [a, b] = [received[2], received[3]];
    const phoneFirst = a && /^(?:\+?254|0)[17]/.test(a);
    const name = phoneFirst ? b : a;
    const phone = phoneFirst ? a : b;
    if (name) out.party = cleanParty(name);
    if (phone) out.phone = maskPhone(phone);
  } else if (sent) {
    out.direction = "out";
    out.amount = money(sent[1]);
    out.party = cleanParty(sent[2]);
    if (sent[3]) out.phone = maskPhone(sent[3]);
  } else {
    const any = t.match(new RegExp(MONEY, "i"));
    if (any) out.amount = money(any[1]);
  }

  // "on 2/12/26 at 9:14 AM" (day/month/year, East Africa Time)
  const when = t.match(/\bon\s+(\d{1,2})\/(\d{1,2})\/(\d{2,4})\s+at\s+(\d{1,2}):(\d{2})\s*([AP]M)/i);
  if (when) {
    const [, d, m, y, h, min, ap] = when;
    const year = y.length === 2 ? 2000 + Number(y) : Number(y);
    let hour = Number(h) % 12;
    if (ap.toUpperCase() === "PM") hour += 12;
    const pad = (n: number | string) => String(n).padStart(2, "0");
    if (Number(m) >= 1 && Number(m) <= 12 && Number(d) >= 1 && Number(d) <= 31) {
      out.occurredAt = `${year}-${pad(m)}-${pad(d)}T${pad(hour)}:${pad(min)}`;
    }
  }

  const fee = t.match(new RegExp(`Transaction cost,?\\s*${MONEY}`, "i"));
  if (fee) out.fee = money(fee[1]);

  return out;
}
