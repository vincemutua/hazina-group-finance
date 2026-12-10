// The demo scenario (requirements §10.2): a believable year for a church youth group, as plain
// data. It lists events only: who exists, the activities as planned, and every payment,
// expense, deposit and closing. Balances, the kitty, Paid / Owing and surpluses are never
// typed here: the app calculates them (requirements §10.3).
//
// Everything is invented: names, phone numbers, venues and vendors. Amounts are in Ksh
// (whole shillings); the runner converts them to cents. Times are East Africa Time.

export type Kitty = "donation" | "church-support" | "other-income";
export type KittyExpense = "welfare" | "supplies" | "church-events" | "other-expense";

/** Members by key (the key is only used inside this file). */
export const members: Record<string, string> = {
  brian: "Brian Kamau",
  faith: "Faith Kamau",
  mercy: "Mercy Achieng",
  collins: "Collins Otieno",
  ivy: "Ivy Njeri",
  tevin: "Tevin Njeri",
  zawadi: "Zawadi Mwangi",
  ryan: "Ryan Mwangi",
  fidel: "Fidel Otieno",
  sharon: "Sharon Atieno",
  stacy: "Stacy Mueni",
  allan: "Allan Kilonzo",
  natasha: "Natasha Waweru",
  trevor: "Trevor Waweru",
  joy: "Joy Chebet",
  ian: "Ian Kipkemboi",
  kelvin: "Kelvin Ombati",
  diana: "Diana Kerubo",
  moses: "Moses Nyakundi",
  wanjiku: "Wanjiku Njoroge",
  samuel: "Samuel Kimani",
  purity: "Purity Wangari",
  brenda: "Brenda Wangui",
  victor: "Victor Kiplagat",
  cynthia: "Cynthia Ouma",
  eric: "Eric Githinji",
  abigail: "Abigail Musyoka",
  felix: "Felix Omondi",
  teresia: "Teresia Wairimu",
  gabriel: "Gabriel Nzioka",
  lilian: "Lilian Macharia",
  elvis: "Elvis Kipruto",
  // Older youth who pay for themselves.
  kevin: "Kevin Otieno",
  dennis: "Dennis Kiprop",
  winnie: "Winnie Achieng",
  hassan: "Hassan Juma",
  michelle: "Michelle Wambui",
  ken: "Ken Mutua",
  sheila: "Sheila Nekesa",
  oscar: "Oscar Ndungu",
};

/** Parents and guardians, with the members they pay for. Names as M-PESA shows them. */
export const guardians: { key: string; mpesaName: string; phone: string; relationship: "parent" | "guardian"; members: string[] }[] = [
  { key: "g-grace", mpesaName: "GRACE WANJIRU KAMAU", phone: "0722***418", relationship: "parent", members: ["brian", "faith"] },
  { key: "g-peter", mpesaName: "PETER OCHIENG ODHIAMBO", phone: "0733***902", relationship: "parent", members: ["mercy", "collins"] },
  { key: "g-mary", mpesaName: "MARY WANJIRU NJERI", phone: "0712***655", relationship: "parent", members: ["ivy", "tevin"] },
  { key: "g-john", mpesaName: "JOHN KAMAU MWANGI", phone: "0721***034", relationship: "parent", members: ["zawadi", "ryan"] },
  { key: "g-ann", mpesaName: "ANN AKINYI OTIENO", phone: "0790***271", relationship: "parent", members: ["fidel", "sharon"] },
  { key: "g-paul", mpesaName: "PAUL MUTUA KILONZO", phone: "0708***563", relationship: "parent", members: ["stacy", "allan"] },
  { key: "g-lucy", mpesaName: "LUCY NYAMBURA WAWERU", phone: "0727***840", relationship: "parent", members: ["natasha", "trevor"] },
  { key: "g-sarah", mpesaName: "SARAH JEPCHUMBA KIPROP", phone: "0726***317", relationship: "parent", members: ["joy", "ian"] },
  { key: "g-esther", mpesaName: "ESTHER MORAA NYANCHAMA", phone: "0715***482", relationship: "parent", members: ["kelvin", "diana", "moses"] },
  { key: "g-joseph", mpesaName: "JOSEPH KIMANI NJOROGE", phone: "0723***119", relationship: "parent", members: ["wanjiku", "samuel", "purity"] },
  { key: "g-agnes", mpesaName: "AGNES WANGARI", phone: "0702***745", relationship: "parent", members: ["brenda"] },
  { key: "g-daniel", mpesaName: "DANIEL KIPLAGAT", phone: "0729***650", relationship: "parent", members: ["victor"] },
  { key: "g-ruth", mpesaName: "RUTH ATIENO OUMA", phone: "0741***228", relationship: "parent", members: ["cynthia"] },
  { key: "g-james", mpesaName: "JAMES MAINA GITHINJI", phone: "0720***907", relationship: "parent", members: ["eric"] },
  { key: "g-caroline", mpesaName: "CAROLINE MUENI MUSYOKA", phone: "0795***361", relationship: "parent", members: ["abigail"] },
  { key: "g-george", mpesaName: "GEORGE OMONDI", phone: "0711***586", relationship: "guardian", members: ["felix"] },
  { key: "g-nancy", mpesaName: "NANCY WAIRIMU", phone: "0746***013", relationship: "parent", members: ["teresia"] },
  { key: "g-francis", mpesaName: "FRANCIS MUTISO NZIOKA", phone: "0728***774", relationship: "parent", members: ["gabriel"] },
  { key: "g-jane", mpesaName: "JANE WANJIKU MACHARIA", phone: "0710***295", relationship: "parent", members: ["lilian"] },
  { key: "g-tabitha", mpesaName: "TABITHA CHEPKOECH", phone: "0724***836", relationship: "guardian", members: ["elvis"] },
];

/** Members who pay for themselves, with their own M-PESA name and number. */
export const selfPayers: { member: string; mpesaName: string; phone: string }[] = [
  { member: "kevin", mpesaName: "KEVIN OTIENO", phone: "0745***203" },
  { member: "dennis", mpesaName: "DENNIS KIPROP", phone: "0748***118" },
  { member: "winnie", mpesaName: "WINNIE ACHIENG", phone: "0769***540" },
  { member: "hassan", mpesaName: "HASSAN JUMA", phone: "0757***672" },
  { member: "michelle", mpesaName: "MICHELLE WAMBUI", phone: "0796***385" },
  { member: "ken", mpesaName: "KEN MUTUA", phone: "0759***491" },
  { member: "sheila", mpesaName: "SHEILA NEKESA", phone: "0768***027" },
  { member: "oscar", mpesaName: "OSCAR NDUNGU", phone: "0743***860" },
];

export type ActivitySeed = {
  key: string;
  kind: "registration" | "activity";
  name: string;
  venue?: string;
  activityDate: string;
  collectionStart: string;
  deadline: string;
  expectedHeadcount?: number;
  churchSupport?: number;
  /** Budget items; with no fee given, the app suggests one from these. */
  services?: { name: string; basis: "total" | "per_member"; amount: number; note?: string; supplier?: string }[];
  fee?: number;
  /** Members the treasurer lists as expected to take part (beyond those who pay). */
  expected?: "registered" | string[];
};

export const activities: ActivitySeed[] = [
  {
    key: "reg",
    kind: "registration",
    name: "Registration 2026",
    activityDate: "2026-01-04",
    collectionStart: "2026-01-04",
    deadline: "2026-02-28",
    fee: 100,
  },
  {
    key: "camp",
    kind: "activity",
    name: "Youth Camp 2026",
    venue: "Kibwezi Youth Centre",
    activityDate: "2026-08-14",
    collectionStart: "2026-06-15",
    deadline: "2026-08-07",
    expectedHeadcount: 30,
    churchSupport: 6_000,
    services: [
      { name: "Transport", basis: "total", amount: 24_000, note: "2 shuttles, return", supplier: "Kibwezi Shuttle Services" },
      { name: "Venue", basis: "total", amount: 9_000, note: "2 nights" },
      { name: "Food", basis: "per_member", amount: 900, note: "3 meals a day" },
    ],
  },
  {
    key: "team",
    kind: "activity",
    name: "Team Building 2026",
    venue: "Brackenhurst, Limuru",
    activityDate: "2026-12-13",
    collectionStart: "2026-11-02",
    deadline: "2026-12-08",
    expectedHeadcount: 36,
    services: [
      { name: "Transport", basis: "total", amount: 9_000, supplier: "Limuru Shuttle Services" },
      { name: "Food", basis: "per_member", amount: 250, note: "Lunch and a soda" },
    ],
    expected: "registered",
  },
  {
    key: "xmas",
    kind: "activity",
    name: "Christmas Party 2026",
    venue: "Parish hall",
    activityDate: "2026-12-20",
    collectionStart: "2026-12-07",
    deadline: "2026-12-17",
    expectedHeadcount: 35,
    services: [
      { name: "Venue", basis: "total", amount: 3_000, note: "Half day" },
      { name: "Food", basis: "per_member", amount: 300 },
    ],
  },
];

/** A line of a payment: for a member's activity fee, or for the kitty. Amount defaults to an even split. */
export type For = { member: string; activity: string; amount?: number } | { kitty: Kitty; activity?: string; amount?: number };

export type Event =
  | {
      type: "payment";
      at: string; // "YYYY-MM-DD HH:mm" EAT
      source: "mpesa" | "cash" | "bank";
      /** A guardian key, a self-paying member key, or a literal sender (church, well-wisher, new payer). */
      from: string | { name: string; phone?: string };
      amount: number;
      /** Omitted: the payment waits in To sort. */
      for?: For[];
      note?: string;
    }
  | {
      type: "expense";
      at: string;
      channel: "send_money" | "pochi" | "paybill" | "buy_goods" | "cash";
      payee: string;
      number?: string;
      amount: number;
      fee?: number;
      activity?: string;
      service?: string;
      kitty?: KittyExpense;
      note?: string;
    }
  | { type: "deposit"; at: string; amount: number; covers: string[] /* ids of cash payments */ }
  | { type: "close"; at: string; activity: string }
  | { type: "expect"; activity: string; members: "registered" | string[] };

const reg = (members: string[]) => members.map((m) => ({ member: m, activity: "reg" }));
const camp = (members: string[]) => members.map((m) => ({ member: m, activity: "camp" }));
const team = (members: string[]) => members.map((m) => ({ member: m, activity: "team" }));

/** The year, in order. Cash payments that are later deposited carry an `id` in their note. */
export const events: (Event & { id?: string })[] = [
  // ---- January–February: Registration 2026, Ksh 100 each. Most members pay.
  { type: "payment", at: "2026-01-05 19:12", source: "mpesa", from: "g-grace", amount: 200, for: reg(["brian", "faith"]) },
  { type: "payment", at: "2026-01-06 08:40", source: "mpesa", from: "g-peter", amount: 200, for: reg(["mercy", "collins"]) },
  { type: "payment", at: "2026-01-06 21:05", source: "mpesa", from: "g-mary", amount: 200, for: reg(["ivy", "tevin"]) },
  { type: "payment", at: "2026-01-07 17:22", source: "mpesa", from: "kevin", amount: 100, for: reg(["kevin"]) },
  { type: "payment", at: "2026-01-08 12:10", source: "mpesa", from: "g-john", amount: 100, for: reg(["zawadi"]) },
  { type: "payment", at: "2026-01-09 20:31", source: "mpesa", from: "dennis", amount: 100, for: reg(["dennis"]) },
  { type: "payment", at: "2026-01-10 09:15", source: "mpesa", from: "g-ann", amount: 200, for: reg(["fidel", "sharon"]) },
  { id: "cash-reg-paul", type: "payment", at: "2026-01-11 12:30", source: "cash", from: "g-paul", amount: 200, for: reg(["stacy", "allan"]), note: "Paid at Sunday service" },
  { type: "deposit", at: "2026-01-12 10:05", amount: 200, covers: ["cash-reg-paul"] },
  { type: "payment", at: "2026-01-12 18:47", source: "mpesa", from: "winnie", amount: 100, for: reg(["winnie"]) },
  { type: "payment", at: "2026-01-13 07:55", source: "mpesa", from: "g-lucy", amount: 200, for: reg(["natasha", "trevor"]) },
  { type: "payment", at: "2026-01-14 19:40", source: "mpesa", from: "g-sarah", amount: 200, for: reg(["joy", "ian"]) },
  { type: "payment", at: "2026-01-15 13:02", source: "mpesa", from: "g-esther", amount: 300, for: reg(["kelvin", "diana", "moses"]) },
  { type: "payment", at: "2026-01-17 10:26", source: "mpesa", from: "g-joseph", amount: 300, for: reg(["wanjiku", "samuel", "purity"]) },
  { type: "payment", at: "2026-01-18 16:11", source: "mpesa", from: "g-agnes", amount: 100, for: reg(["brenda"]) },
  { type: "payment", at: "2026-01-19 20:58", source: "mpesa", from: "michelle", amount: 100, for: reg(["michelle"]) },
  { type: "payment", at: "2026-01-20 08:33", source: "mpesa", from: "g-daniel", amount: 100, for: reg(["victor"]) },
  { type: "payment", at: "2026-01-22 19:14", source: "mpesa", from: "g-ruth", amount: 100, for: reg(["cynthia"]) },
  { type: "payment", at: "2026-01-24 15:49", source: "mpesa", from: "ken", amount: 100, for: reg(["ken"]) },
  { type: "payment", at: "2026-01-25 11:20", source: "mpesa", from: "g-james", amount: 100, for: reg(["eric"]) },
  { type: "payment", at: "2026-01-27 18:05", source: "mpesa", from: "g-caroline", amount: 100, for: reg(["abigail"]) },
  { type: "payment", at: "2026-02-02 07:42", source: "mpesa", from: "g-george", amount: 100, for: reg(["felix"]) },
  { type: "payment", at: "2026-02-03 21:16", source: "mpesa", from: "sheila", amount: 100, for: reg(["sheila"]) },
  { type: "payment", at: "2026-02-05 12:51", source: "mpesa", from: "g-nancy", amount: 100, for: reg(["teresia"]) },
  { type: "payment", at: "2026-02-09 17:38", source: "mpesa", from: "g-francis", amount: 100, for: reg(["gabriel"]) },
  { type: "payment", at: "2026-02-14 09:07", source: "mpesa", from: "g-jane", amount: 100, for: reg(["lilian"]) },
  // Registration closes: its total moves to the kitty (no costs).
  { type: "close", at: "2026-03-01 10:00", activity: "reg" },

  // ---- April–May: general church support, supplies.
  { type: "payment", at: "2026-04-12 11:30", source: "bank", from: { name: "ST. JOSEPH PARISH" }, amount: 10_000, for: [{ kitty: "church-support" }], note: "General support for the youth" },
  { type: "expense", at: "2026-05-09 14:20", channel: "buy_goods", payee: "TEXTBOOK CENTRE", number: "512 833", amount: 1_450, kitty: "supplies", note: "Bible study guides" },
  { type: "payment", at: "2026-06-06 16:45", source: "mpesa", from: { name: "ALICE MWENDE KIOKO", phone: "0733***580" }, amount: 2_000, for: [{ kitty: "donation" }], note: "Well-wisher" },

  // ---- June–August: Youth Camp 2026 (fee from the budget, Ksh 1,800).
  { type: "payment", at: "2026-06-16 19:20", source: "mpesa", from: "g-grace", amount: 3_600, for: camp(["brian", "faith"]) },
  { type: "payment", at: "2026-06-18 08:05", source: "mpesa", from: "g-joseph", amount: 5_400, for: camp(["wanjiku", "samuel", "purity"]) },
  { type: "payment", at: "2026-06-20 20:44", source: "mpesa", from: "kevin", amount: 1_800, for: camp(["kevin"]) },
  { type: "payment", at: "2026-06-23 12:15", source: "mpesa", from: "g-peter", amount: 3_600, for: camp(["mercy", "collins"]) },
  // An instalment: Ksh 1,000 now, Ksh 800 later.
  { type: "payment", at: "2026-06-28 18:30", source: "mpesa", from: "g-ruth", amount: 1_000, for: camp(["cynthia"]) },
  { type: "payment", at: "2026-06-30 09:41", source: "mpesa", from: "g-lucy", amount: 3_600, for: camp(["natasha", "trevor"]) },
  { type: "payment", at: "2026-07-02 21:10", source: "mpesa", from: "g-ann", amount: 3_600, for: camp(["fidel", "sharon"]) },
  { type: "payment", at: "2026-07-04 07:58", source: "mpesa", from: "dennis", amount: 1_800, for: camp(["dennis"]) },
  { type: "payment", at: "2026-07-06 17:26", source: "mpesa", from: "g-john", amount: 3_600, for: camp(["zawadi", "ryan"]) },
  { type: "payment", at: "2026-07-08 13:37", source: "mpesa", from: "g-esther", amount: 3_600, for: camp(["kelvin", "diana"]) },
  { type: "payment", at: "2026-07-10 19:03", source: "mpesa", from: "winnie", amount: 1_800, for: camp(["winnie"]) },
  { type: "payment", at: "2026-07-12 10:22", source: "mpesa", from: "g-mary", amount: 1_800, for: camp(["ivy"]) },
  { type: "payment", at: "2026-07-14 16:50", source: "mpesa", from: "g-paul", amount: 1_800, for: camp(["stacy"]) },
  { type: "payment", at: "2026-07-15 20:18", source: "mpesa", from: "michelle", amount: 1_800, for: camp(["michelle"]) },
  { type: "payment", at: "2026-07-17 08:47", source: "mpesa", from: "g-sarah", amount: 1_800, for: camp(["joy"]) },
  { type: "payment", at: "2026-07-18 14:09", source: "mpesa", from: "g-agnes", amount: 1_800, for: camp(["brenda"]) },
  { type: "payment", at: "2026-07-20 11:00", source: "bank", from: { name: "ST. JOSEPH PARISH" }, amount: 6_000, for: [{ kitty: "church-support", activity: "camp" }], note: "Church support for the camp" },
  { type: "payment", at: "2026-07-20 19:35", source: "mpesa", from: "g-ruth", amount: 800, for: camp(["cynthia"]), note: "Balance" },
  { type: "payment", at: "2026-07-22 18:12", source: "mpesa", from: "g-james", amount: 1_800, for: camp(["eric"]) },
  { type: "expense", at: "2026-07-25 10:30", channel: "paybill", payee: "KIBWEZI YOUTH CENTRE", number: "247 247", amount: 9_000, fee: 34, activity: "camp", service: "Venue", note: "Acc. CAMP2026" },
  { type: "payment", at: "2026-07-27 21:02", source: "mpesa", from: "ken", amount: 1_800, for: camp(["ken"]) },
  { type: "payment", at: "2026-07-29 12:44", source: "mpesa", from: "g-caroline", amount: 1_800, for: camp(["abigail"]) },
  { type: "payment", at: "2026-08-01 09:18", source: "mpesa", from: "sheila", amount: 1_800, for: camp(["sheila"]) },
  { type: "payment", at: "2026-08-03 17:55", source: "mpesa", from: "g-francis", amount: 1_800, for: camp(["gabriel"]) },
  { type: "payment", at: "2026-08-06 20:27", source: "mpesa", from: "g-jane", amount: 1_800, for: camp(["lilian"]) },
  // A late payment, after the 7 August deadline: still counts, flagged Late.
  { type: "payment", at: "2026-08-10 07:40", source: "mpesa", from: "g-daniel", amount: 1_800, for: camp(["victor"]) },
  { type: "expense", at: "2026-08-12 15:10", channel: "buy_goods", payee: "KIBWEZI SHUTTLE SERVICES", number: "883 410", amount: 24_000, activity: "camp", service: "Transport", note: "Bus, return trip" },
  { type: "expense", at: "2026-08-13 09:25", channel: "pochi", payee: "MAMA NJOKI CATERERS", number: "0722***961", amount: 27_900, fee: 87, activity: "camp", service: "Food", note: "Meals for 31" },
  { type: "close", at: "2026-08-20 18:00", activity: "camp" },

  // ---- September–October: kitty spending.
  { type: "expense", at: "2026-09-20 13:15", channel: "send_money", payee: "BEATRICE ACHIENG", number: "0718***442", amount: 2_000, fee: 33, kitty: "welfare", note: "Get-well gift for a member's family" },
  { type: "expense", at: "2026-10-04 11:50", channel: "paybill", payee: "ST. JOSEPH PARISH COUNCIL", number: "400 222", amount: 1_500, fee: 23, kitty: "church-events", note: "Youth Sunday decorations" },

  // ---- November–December: Team Building 2026 (Ksh 500), still collecting.
  { type: "expect", activity: "team", members: "registered" },
  { type: "payment", at: "2026-11-03 19:05", source: "mpesa", from: "g-grace", amount: 1_000, for: team(["brian", "faith"]) },
  { type: "payment", at: "2026-11-05 08:20", source: "mpesa", from: "g-peter", amount: 1_000, for: team(["mercy", "collins"]) },
  { type: "payment", at: "2026-11-06 21:33", source: "mpesa", from: "g-mary", amount: 1_000, for: team(["ivy", "tevin"]) },
  // A member paying for a sibling: Dennis pays for himself and Joy.
  { type: "payment", at: "2026-11-07 18:14", source: "mpesa", from: "dennis", amount: 1_000, for: team(["dennis", "joy"]) },
  { type: "payment", at: "2026-11-09 12:48", source: "mpesa", from: "g-joseph", amount: 1_500, for: team(["wanjiku", "samuel", "purity"]) },
  { type: "payment", at: "2026-11-10 17:30", source: "mpesa", from: "g-ann", amount: 1_000, for: team(["fidel", "sharon"]) },
  { type: "payment", at: "2026-11-12 20:02", source: "mpesa", from: "kevin", amount: 500, for: team(["kevin"]) },
  { type: "payment", at: "2026-11-14 09:36", source: "mpesa", from: "g-lucy", amount: 1_000, for: team(["natasha", "trevor"]) },
  { type: "payment", at: "2026-11-16 19:47", source: "mpesa", from: "g-john", amount: 500, for: team(["zawadi"]) },
  { type: "payment", at: "2026-11-18 13:25", source: "mpesa", from: "g-sarah", amount: 500, for: team(["ian"]) },
  // An overpayment: Ksh 600 for a Ksh 500 fee (Ksh 100 credit).
  { type: "payment", at: "2026-11-19 07:58", source: "mpesa", from: "g-james", amount: 600, for: team(["eric"]) },
  { type: "payment", at: "2026-11-20 18:40", source: "mpesa", from: "winnie", amount: 500, for: team(["winnie"]) },
  // Cash collected at church on Sunday, deposited on Tuesday.
  { id: "cash-team-paul", type: "payment", at: "2026-11-22 12:15", source: "cash", from: "g-paul", amount: 500, for: team(["stacy"]), note: "Paid at Sunday service" },
  { id: "cash-team-caroline", type: "payment", at: "2026-11-22 12:20", source: "cash", from: "g-caroline", amount: 500, for: team(["abigail"]), note: "Paid at Sunday service" },
  { id: "cash-team-nancy", type: "payment", at: "2026-11-22 12:26", source: "cash", from: "g-nancy", amount: 500, for: team(["teresia"]), note: "Paid at Sunday service" },
  { type: "deposit", at: "2026-11-24 10:40", amount: 1_500, covers: ["cash-team-paul", "cash-team-caroline", "cash-team-nancy"] },
  { type: "payment", at: "2026-11-25 20:11", source: "mpesa", from: "g-daniel", amount: 500, for: team(["victor"]) },
  { type: "payment", at: "2026-11-26 08:52", source: "mpesa", from: "g-ruth", amount: 500, for: team(["cynthia"]) },
  { type: "payment", at: "2026-11-27 17:19", source: "mpesa", from: "michelle", amount: 500, for: team(["michelle"]) },
  { type: "expense", at: "2026-11-28 11:05", channel: "buy_goods", payee: "LIMURU SHUTTLE SERVICES", number: "771 905", amount: 4_500, activity: "team", service: "Transport", note: "Bus deposit (half)" },
  { type: "payment", at: "2026-11-29 19:28", source: "mpesa", from: "g-francis", amount: 500, for: team(["gabriel"]) },
  { type: "payment", at: "2026-11-30 21:40", source: "mpesa", from: "g-jane", amount: 500, for: team(["lilian"]) },
  { type: "payment", at: "2026-12-01 07:35", source: "mpesa", from: "g-george", amount: 500, for: team(["felix"]) },
  // Waiting in To sort: two known guardians and a payer seen for the first time.
  { type: "payment", at: "2026-12-02 18:23", source: "mpesa", from: { name: "ESTHER MORAA NYANCHAMA", phone: "0715***482" }, amount: 1_000 },
  { type: "payment", at: "2026-12-02 20:05", source: "mpesa", from: { name: "AGNES WANGARI", phone: "0702***745" }, amount: 500 },
  { type: "payment", at: "2026-12-03 07:12", source: "mpesa", from: { name: "PAULINE AKOTH OKOTH", phone: "0701***354" }, amount: 500 },
];
