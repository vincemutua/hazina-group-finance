// Spreadsheet import templates (requirements §10.1d): one-off backfills of members, payers
// (parents, guardians, anyone paying for members) and past transactions. Plain data, shared by
// the template download, the reader and the import service.

export type ImportKind = "members" | "payers" | "transactions";

export type Column = { key: string; label: string; required?: boolean; help: string };

export const TEMPLATES: Record<ImportKind, { title: string; description: string; columns: Column[]; example: string[][] }> = {
  members: {
    title: "Members",
    description: "The member list. Import this first: payers and transactions refer to members by name.",
    columns: [
      { key: "full_name", label: "full_name", required: true, help: "The member's name, e.g. Alice Wambui." },
      { key: "phone", label: "phone", help: "Optional. Stored partly hidden (0712***678)." },
      { key: "pays_for_self", label: "pays_for_self", help: "yes if the member sends their own M-PESA payments; otherwise leave empty." },
      { key: "mpesa_name", label: "mpesa_name", help: "Optional: the name M-PESA shows for them, if different (e.g. ALICE W KAMAU)." },
    ],
    example: [
      ["Alice Wambui", "0712345678", "yes", "ALICE WAMBUI"],
      ["Brian Otieno", "", "", ""],
    ],
  },
  payers: {
    title: "Payers",
    description: "Someone who pays for one or more members: a parent, guardian, relative or anyone else.",
    columns: [
      { key: "payer_name", label: "payer_name", required: true, help: "As M-PESA shows it, e.g. JANE WANJIKU." },
      { key: "phone", label: "phone", help: "Optional, helps tell apart two payers with the same name." },
      { key: "relationship", label: "relationship", help: "parent, guardian, sibling or other (default other)." },
      { key: "members", label: "members", required: true, help: "The members they pay for, separated by ; e.g. Alice Wambui; Brian Otieno." },
    ],
    example: [["JANE WANJIKU", "0722111333", "parent", "Alice Wambui; Brian Otieno"]],
  },
  transactions: {
    title: "Past transactions",
    description: "Money in and out from before Hazina. Every M-PESA row needs its receipt number.",
    columns: [
      { key: "date", label: "date", required: true, help: "2026-11-07 or 07/11/2026 (day first)." },
      { key: "time", label: "time", help: "Optional, 24-hour, e.g. 17:57 (East Africa Time). Default 12:00." },
      { key: "direction", label: "direction", required: true, help: "in or out." },
      { key: "method", label: "method", required: true, help: "Money in: mpesa, cash or bank. Money out: send_money, pochi, paybill, buy_goods or cash." },
      { key: "receipt", label: "receipt", help: "M-PESA receipt (10 letters and digits). Required unless the method is cash." },
      { key: "name", label: "name", required: true, help: "Who paid (money in) or who was paid (money out)." },
      { key: "phone", label: "phone", help: "Optional." },
      { key: "amount", label: "amount", required: true, help: "In shillings, e.g. 1000 or 1,000.00." },
      { key: "for", label: "for", help: "An activity's exact name, or kitty. Empty money in waits in To sort." },
      { key: "members", label: "members", help: "Money in for an activity: the members it covers, separated by ; (split equally)." },
      { key: "category", label: "category", help: "For the kitty. In: donation, church-support, other-income. Out: welfare, supplies, church-events, other-expense." },
      { key: "service", label: "service", help: "Money out for an activity: the budget line, e.g. Transport (optional)." },
      { key: "fee", label: "fee", help: "Money out: the M-PESA charge in shillings (optional)." },
      { key: "note", label: "note", help: "Optional." },
    ],
    example: [
      ["2026-11-07", "17:57", "in", "mpesa", "UK7ND0U42T", "JANE WANJIKU", "0720000078", "1000", "Team Building 2026", "Alice Wambui; Brian Otieno", "", "", "", ""],
      ["2026-11-08", "10:00", "out", "buy_goods", "UK8AB12345", "NAIVAS", "", "1500", "kitty", "", "supplies", "", "0", "Snacks"],
      ["2026-11-09", "", "in", "cash", "", "PETER OTIENO", "", "200", "kitty", "", "donation", "", "", "Sunday collection"],
    ],
  },
};

const csvCell = (v: string) => (/[",\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);

/** The template as CSV: header row, then the examples (to replace with real rows). */
export function templateCsv(kind: ImportKind): string {
  const t = TEMPLATES[kind];
  return [t.columns.map((c) => c.label), ...t.example].map((r) => r.map(csvCell).join(",")).join("\r\n") + "\r\n";
}

export const isImportKind = (v: unknown): v is ImportKind => v === "members" || v === "payers" || v === "transactions";
