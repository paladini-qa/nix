import { createHmac } from "node:crypto";
import { describe, expect, it } from "vitest";
import { isoDay, stageCardTransaction, verifyPluggySignature } from "../../../supabase/functions/pluggy-pilot/normalize";

const mapping = { user_id: "owner", account_id: "card", payment_method: "Cartão" };
const bills = new Map([["closed", "2026-12-05"]]);
const purchase = {
  id: "purchase", providerId: "issuer-id", accountId: "card", description: " Mercado ",
  amount: 59.9, date: "2026-11-12T00:00:00Z", currencyCode: "BRL", type: "DEBIT",
  creditCardMetadata: { billId: "closed" },
};

describe("Meu Pluggy", () => {
  it("stages an expense in its closed bill with its original purchase date", () => {
    expect(stageCardTransaction(purchase, mapping, bills)).toEqual({
      ...mapping, external_id: "purchase", provider_id: "issuer-id", description: "Mercado",
      amount: 59.9, type: "expense", date: "2026-11-12", invoice_due_date: "2026-12-05",
    });
  });

  it("excludes card bill payments, purchases on an open bill, and unrelated cards", () => {
    expect(stageCardTransaction({ ...purchase, operationType: "PAGAMENTO_FATURA" }, mapping, bills)).toBeNull();
    expect(stageCardTransaction({ ...purchase, creditCardMetadata: { billId: "open" } }, mapping, bills)).toBeNull();
    expect(stageCardTransaction({ ...purchase, accountId: "other" }, mapping, bills)).toBeNull();
  });

  it("uses the BRL equivalent for foreign refunds and requires a valid date", () => {
    const refund = { ...purchase, currencyCode: "USD", amount: -10, type: "CREDIT" };
    expect(stageCardTransaction(refund, mapping, bills)).toBeNull();
    expect(stageCardTransaction({ ...refund, amountInAccountCurrency: -50.34 }, mapping, bills))
      .toMatchObject({ amount: 50.34, type: "income" });
    expect(isoDay("2026-02-30T00:00:00Z")).toBeNull();
  });

  it("checks the timestamp and the original webhook body", async () => {
    const payload = '{"event":"item/updated"}';
    const now = Date.parse("2026-12-01T12:00:00Z");
    const time = now / 1000;
    const secret = "whsec_test";
    const signature = `t=${time},v1=${createHmac("sha256", secret).update(time + "." + payload).digest("hex")}`;
    await expect(verifyPluggySignature(payload, signature, secret, now)).resolves.toBe(true);
    await expect(verifyPluggySignature(payload + " ", signature, secret, now)).resolves.toBe(false);
    await expect(verifyPluggySignature(payload, signature, secret, now + 301_000)).resolves.toBe(false);
  });
});
