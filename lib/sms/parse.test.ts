// SMS paste parser (requirements §10.1a). Every sample is anonymised: invented names, receipts
// and phone numbers in Safaricom's wording. Add a sample here for each new wording found.

import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { parseMessages, parseMpesaSms, splitMessages } from "./parse";

describe("parseMpesaSms", () => {
  test("money received from a person", () => {
    const p = parseMpesaSms(
      "UK7ND0U42T Confirmed.You have received Ksh1,000.00 from JANE  WANJIKU 0720***078 on 7/11/26 at 5:57 PM  New M-PESA balance is Ksh1,346.48. Invest & earn daily interest with ZIIDI on https://example.com",
    );
    assert.deepEqual(
      { kind: p.kind, receipt: p.receipt, direction: p.direction, amount: p.amount, party: p.party, phone: p.phone, occurredAt: p.occurredAt, balance: p.balance },
      { kind: "received", receipt: "UK7ND0U42T", direction: "in", amount: 100000, party: "JANE WANJIKU", phone: "0720***078", occurredAt: "2026-11-07T17:57", balance: 134648 },
    );
  });

  test("money received, phone before the name", () => {
    const p = parseMpesaSms("TLC5F6G7HI Confirmed. on 2/12/26 at 9:14 AM Ksh50.00 received from 254712***678 MARY NJERI. New Account balance is Ksh900.00");
    assert.equal(p.kind, "received");
    assert.equal(p.amount, 5000);
    assert.equal(p.party, "MARY NJERI");
    assert.equal(p.phone, "0712***678");
    assert.equal(p.occurredAt, "2026-12-02T09:14");
  });

  test("a bank transfer in (church support)", () => {
    const p = parseMpesaSms("TLB8C9D0EF Confirmed.You have received Ksh10,000.00 from KCB BANK 0711***000 on 3/12/26 at 11:02 AM New M-PESA balance is Ksh12,000.00.");
    assert.equal(p.kind, "bank_transfer");
    assert.equal(p.direction, "in");
    assert.equal(p.amount, 1000000);
  });

  test("send money, with the charge", () => {
    const p = parseMpesaSms(
      "TLC7K2M1AB Confirmed. Ksh1,700.00 sent to PETER OTIENO 0712345678 on 2/12/26 at 3:05 PM. New M-PESA balance is Ksh2,300.00. Transaction cost, Ksh23.00. Amount you can transact within the day is 498,300.00.",
    );
    assert.equal(p.kind, "send_money");
    assert.equal(p.direction, "out");
    assert.equal(p.amount, 170000);
    assert.equal(p.party, "PETER OTIENO");
    assert.equal(p.phone, "0712***678");
    assert.equal(p.fee, 2300);
    assert.equal(p.balance, 230000);
    assert.equal(p.occurredAt, "2026-12-02T15:05");
  });

  test("paybill, with the account number", () => {
    const p = parseMpesaSms("TLC2B3C4DE Confirmed. Ksh2,000.00 sent to KPLC PREPAID for account 12345 on 2/12/26 at 8:00 AM New M-PESA balance is Ksh500.00. Transaction cost, Ksh0.00.");
    assert.equal(p.kind, "paybill");
    assert.equal(p.party, "KPLC PREPAID");
    assert.equal(p.account, "12345");
    assert.equal(p.amount, 200000);
    assert.equal(p.fee, 0);
  });

  test("buy goods", () => {
    const p = parseMpesaSms("TLC9P0Q1RS Confirmed. Ksh500.00 paid to NAIVAS SUPERMARKET. on 2/12/26 at 1:00 PM.New M-PESA balance is Ksh1,500.00. Transaction cost, Ksh0.00.");
    assert.equal(p.kind, "buy_goods");
    assert.equal(p.direction, "out");
    assert.equal(p.party, "NAIVAS SUPERMARKET");
    assert.equal(p.occurredAt, "2026-12-02T13:00");
  });

  test("a Pochi la Biashara payment (no phone number)", () => {
    const p = parseMpesaSms("TLA1B2C3D4 Confirmed. Ksh3,000.00 sent to MAMA MBOGA FOODS on 4/12/26 at 12:30 PM. New M-PESA balance is Ksh9,000.00. Transaction cost, Ksh0.00.");
    assert.equal(p.kind, "pochi");
    assert.equal(p.party, "MAMA MBOGA FOODS");
    assert.equal(p.phone, undefined);
  });

  test("a cash deposit at an agent", () => {
    const p = parseMpesaSms("TLD1E2F3GH Confirmed. On 2/12/26 at 3:00 PM Give Ksh2,000.00 cash to JOY SHOP New M-PESA balance is Ksh4,000.00. You can now access M-PESA via *334#");
    assert.equal(p.kind, "deposit");
    assert.equal(p.direction, "in");
    assert.equal(p.amount, 200000);
    assert.equal(p.party, "JOY SHOP");
    assert.equal(p.occurredAt, "2026-12-02T15:00");
    assert.equal(p.balance, 400000);
  });

  test("a message it can't read keeps the text and stays unknown", () => {
    const p = parseMpesaSms("Dear customer, your Bonga points balance is 120.");
    assert.equal(p.kind, "unknown");
    assert.equal(p.text, "Dear customer, your Bonga points balance is 120.");
    assert.equal(p.direction, undefined);
  });

  test("a 12-hour time after noon and at midnight", () => {
    assert.equal(parseMpesaSms("TLC0000001 Confirmed. Ksh5.00 paid to SHOP. on 1/1/27 at 12:05 AM.New M-PESA balance is Ksh1.00.").occurredAt, "2027-01-01T00:05");
    assert.equal(parseMpesaSms("TLC0000002 Confirmed. Ksh5.00 paid to SHOP. on 1/1/27 at 12:05 PM.New M-PESA balance is Ksh1.00.").occurredAt, "2027-01-01T12:05");
  });
});

describe("several messages pasted at once", () => {
  const two =
    "UK7ND0U42T Confirmed.You have received Ksh1,000.00 from JANE WANJIKU 0720***078 on 7/11/26 at 5:57 PM New M-PESA balance is Ksh1,346.48.\n\n" +
    "TLC9P0Q1RS Confirmed. Ksh500.00 paid to NAIVAS SUPERMARKET. on 8/11/26 at 1:00 PM.New M-PESA balance is Ksh846.48. Transaction cost, Ksh0.00.";

  test("are split into one entry each", () => {
    assert.equal(splitMessages(two).length, 2);
    const [a, b] = parseMessages(two);
    assert.equal(a!.kind, "received");
    assert.equal(b!.kind, "buy_goods");
    assert.equal(b!.receipt, "TLC9P0Q1RS");
  });

  test("even with no blank line between them", () => {
    assert.equal(splitMessages(two.replace("\n\n", " ")).length, 2);
  });

  test("an empty paste gives nothing", () => {
    assert.deepEqual(parseMessages("  \n "), []);
  });
});
