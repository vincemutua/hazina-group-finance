// The demo scenario (requirements v4 §14): a believable 2026 for a youth group, every name and
// number invented. It lists what happened (people, events, money in and out); every total is
// calculated by the app. The same every run.

export const MEMBERS = [
  "Brian Otieno", "Grace Akinyi", "Kevin Mwangi", "Mercy Mwangi", "Faith Njeri", "Dennis Kiprotich",
  "Sharon Chebet", "Ian Kamau", "Joy Wanjiru", "Collins Omondi", "Ann Wairimu", "Victor Mutua",
  "Esther Nyambura", "Felix Ochieng", "Lucy Achieng", "Moses Kiplagat", "Diana Muthoni", "Samuel Njoroge",
  "Purity Wangari", "Allan Barasa", "Cynthia Atieno", "Eric Kipchumba", "Gloria Moraa", "Hillary Kibet",
  "Irene Wambui", "John Maina", "Lilian Jepkosgei", "Mark Odhiambo", "Naomi Kerubo", "Oscar Wekesa",
  "Pauline Nduta", "Ruth Chepkemoi", "Stephen Gitau", "Tabitha Awino", "Peter Ndung'u", "Winnie Nekesa",
  "Ben Kariuki", "Caro Mumbua", "David Onyango", "Edna Kemunto",
] as const;

export const PATRONS = [
  { name: "Joseph Karanja", role: "patron" as const },
  { name: "Agnes Wambui", role: "matron" as const },
  { name: "Rose Adhiambo", role: "matron" as const },
];

/** Parents who pay for their children (third party). */
export const PARENTS: { payer: string; children: string[] }[] = [
  { payer: "JANE MWANGI", children: ["Kevin Mwangi", "Mercy Mwangi"] },
  { payer: "TOM OTIENO", children: ["Brian Otieno"] },
  { payer: "ALICE NJOROGE", children: ["Samuel Njoroge"] },
];

/** M-PESA charges for sending money (close to Safaricom's Send Money tariff). */
export function chargeFor(cents: number) {
  const ksh = cents / 100;
  const fee = ksh <= 100 ? 0 : ksh <= 500 ? 7 : ksh <= 1000 ? 13 : ksh <= 1500 ? 23 : ksh <= 2500 ? 33 : ksh <= 3500 ? 53 : ksh <= 5000 ? 57 : ksh <= 7500 ? 78 : ksh <= 10000 ? 90 : ksh <= 15000 ? 100 : ksh <= 20000 ? 105 : 108;
  return fee * 100;
}
