import "server-only";
import { readDb } from "./sql";
import { getKitty } from "@/lib/services/kitty";
import { balanceChecks } from "@/lib/services/balance";

/** The balance check page: recent checks (status worked out from today's records) and Hazina's balances now. */
export async function getBalancePage() {
  const db = await readDb(); // signed-in check + request time
  const [checks, now] = await Promise.all([balanceChecks(db, undefined, 24), getKitty(db)]);
  return { checks, wallet: now.wallet, cashOnHand: now.cashOnHand };
}
