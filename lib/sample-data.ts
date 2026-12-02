// SAMPLE DATA for the Phase 1 dashboard shell. Replaced by database queries in Phase 2+.
// All money is integer cents. Names and receipts are invented.

/** Fixed "today" so prerendering stays deterministic (no `new Date()` during render). */
export const SAMPLE_TODAY = "2026-11-28T10:30:00+03:00";
export const SAMPLE_MONTH_LABEL = "November 2026";

export type AccountId = "till" | "general" | "cash";

export const accounts: {
  id: AccountId;
  name: string;
  detail: string;
  balance: number;
}[] = [
  { id: "till", name: "Sales Till", detail: "Buy Goods · Till ••• 482", balance: 345_000 },
  { id: "general", name: "General line", detail: "Send Money · 07•• ••• 318", balance: 4_178_000 },
  { id: "cash", name: "Cash on hand", detail: "Entered manually", balance: 200_000 },
];

/** Group funds = Till + General (cash shown separately). */
export const groupFunds = accounts
  .filter((a) => a.id !== "cash")
  .reduce((sum, a) => sum + a.balance, 0);

/** Daily closing balance (Till + General) for the last 30 days, ending today. */
export const dailyBalance: { day: number; balance: number }[] = Array.from(
  { length: 30 },
  (_, i) => {
    const trend = 3_150_000 + i * 46_000;
    const wobble = Math.round(Math.sin(i * 0.9) * 180_000 + Math.cos(i * 0.37) * 90_000);
    return { day: i + 1, balance: i === 29 ? groupFunds : trend + wobble };
  },
);

export const incomeSources = [
  { key: "sales", label: "Sales" },
  { key: "registrations", label: "Registrations" },
  { key: "activities", label: "Activity payments" },
  { key: "contributions", label: "Contributions" },
] as const;

export type IncomeMonth = {
  month: string;
  sales: number;
  registrations: number;
  activities: number;
  contributions: number;
};

export const monthlyIncome: IncomeMonth[] = [
  { month: "Jun", sales: 820_000, registrations: 450_000, activities: 600_000, contributions: 300_000 },
  { month: "Jul", sales: 910_000, registrations: 120_000, activities: 1_500_000, contributions: 250_000 },
  { month: "Aug", sales: 780_000, registrations: 80_000, activities: 2_200_000, contributions: 400_000 },
  { month: "Sep", sales: 1_050_000, registrations: 60_000, activities: 900_000, contributions: 350_000 },
  { month: "Oct", sales: 990_000, registrations: 100_000, activities: 1_200_000, contributions: 300_000 },
  { month: "Nov", sales: 1_120_000, registrations: 150_000, activities: 1_950_000, contributions: 640_000 },
];

export const monthTotals = (m: IncomeMonth) =>
  m.sales + m.registrations + m.activities + m.contributions;

export const moneyIn = {
  current: monthTotals(monthlyIncome[5]!),
  previous: monthTotals(monthlyIncome[4]!),
};

export const spendingByCategory = [
  { key: "activities", label: "Activities", amount: 980_000 },
  { key: "snacks", label: "Snack stock", amount: 620_000 },
  { key: "transport", label: "Transport", amount: 430_000 },
  { key: "fees", label: "M-PESA fees", amount: 105_000 },
] as const;

export const moneyOut = {
  current: spendingByCategory.reduce((s, c) => s + c.amount, 0),
  previous: 2_480_000,
};

export const activities = [
  { id: "team-building", name: "Team building", collected: 1_700_000, target: 3_400_000, paid: 34, members: 68, endsOn: "13 Dec" },
  { id: "youth-camp", name: "Youth camp", collected: 4_250_000, target: 9_000_000, paid: 38, members: 60, endsOn: "20 Dec" },
  { id: "christmas", name: "Christmas party", collected: 600_000, target: 2_000_000, paid: 15, members: 50, endsOn: "24 Dec" },
];

export const todaySales = {
  amount: 124_000,
  count: 37,
  sameDayLastWeek: 108_000,
};

export type TxDirection = "in" | "out" | "transfer";
export type TxStatus = "sorted" | "unsorted";

export type Transaction = {
  id: string;
  receipt: string;
  occurredAt: string;
  direction: TxDirection;
  amount: number;
  party: string;
  account: AccountId;
  category: string | null;
  status: TxStatus;
};

export const transactions: Transaction[] = [
  { id: "t1", receipt: "TKS8H2J4QW", occurredAt: "2026-11-28T09:14:00+03:00", direction: "in", amount: 100_000, party: "MARY W NJERI", account: "general", category: null, status: "unsorted" },
  { id: "t2", receipt: "TKS7Q1M9ZA", occurredAt: "2026-11-28T08:52:00+03:00", direction: "in", amount: 4_000, party: "Till sale", account: "till", category: "Snacks", status: "sorted" },
  { id: "t3", receipt: "TKR5B8C2LP", occurredAt: "2026-11-27T19:40:00+03:00", direction: "in", amount: 50_000, party: "JOHN KAMAU", account: "general", category: null, status: "unsorted" },
  { id: "t4", receipt: "TKR3N6V1XE", occurredAt: "2026-11-27T16:05:00+03:00", direction: "out", amount: 320_000, party: "Naivas Supermarket", account: "general", category: "Snack stock", status: "sorted" },
  { id: "t5", receipt: "TKR2D4F7HU", occurredAt: "2026-11-27T12:30:00+03:00", direction: "transfer", amount: 1_200_000, party: "Sales Till → General line", account: "till", category: "Transfer", status: "sorted" },
  { id: "t6", receipt: "TKR2D4F7HV", occurredAt: "2026-11-27T12:30:00+03:00", direction: "out", amount: 2_900, party: "Withdrawal charge", account: "till", category: "M-PESA fees", status: "sorted" },
  { id: "t7", receipt: "TKQ9W3S5RT", occurredAt: "2026-11-26T20:11:00+03:00", direction: "in", amount: 30_000, party: "GRACE AKINYI", account: "general", category: null, status: "unsorted" },
  { id: "t8", receipt: "CASH-0112", occurredAt: "2026-11-26T18:00:00+03:00", direction: "in", amount: 20_000, party: "Registration (cash)", account: "cash", category: "Registration", status: "sorted" },
  { id: "t9", receipt: "TKQ6A1Z8KD", occurredAt: "2026-11-26T10:22:00+03:00", direction: "out", amount: 500_000, party: "Bus deposit · Team building", account: "general", category: "Transport", status: "sorted" },
  { id: "t10", receipt: "TKQ4E7Y2GM", occurredAt: "2026-11-25T21:47:00+03:00", direction: "in", amount: 150_000, party: "PETER OTIENO", account: "general", category: null, status: "unsorted" },
  { id: "t11", receipt: "TKQ2H5U9PB", occurredAt: "2026-11-25T07:58:00+03:00", direction: "in", amount: 20_000, party: "ANN WAMBUI", account: "general", category: null, status: "unsorted" },
];

/** The "To sort" queue: unsorted incoming payments, newest first. */
export const toSortQueue = transactions.filter((t) => t.status === "unsorted");
