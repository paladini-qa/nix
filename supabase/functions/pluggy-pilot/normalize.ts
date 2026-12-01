export interface PluggyTransaction {
  id: string;
  providerId?: string;
  accountId: string;
  description: string;
  amount: number;
  amountInAccountCurrency?: number;
  currencyCode: string;
  date: string;
  type: string;
  operationType?: string;
  creditCardMetadata?: { billId?: string };
}

export function isoDay(value?: string): string | null {
  const day = value?.slice(0, 10);
  if (!day || !/^\d{4}-\d{2}-\d{2}$/.test(day)) return null;
  const parsed = new Date(day + "T00:00:00Z");
  return Number.isFinite(parsed.valueOf()) && parsed.toISOString().startsWith(day) ? day : null;
}

export function stageCardTransaction(
  transaction: PluggyTransaction,
  mapping: { user_id: string; account_id: string; payment_method: string },
  closedBills: ReadonlyMap<string, string>,
) {
  const billId = transaction.creditCardMetadata?.billId;
  const dueDate = billId && closedBills.get(billId);
  if (!dueDate || !transaction.id || transaction.accountId !== mapping.account_id) return null;
  if (transaction.operationType === "PAGAMENTO_FATURA" || transaction.operationType === "PAGAMENTO") return null;
  if (transaction.type !== "DEBIT" && transaction.type !== "CREDIT") return null;

  const rawAmount = transaction.currencyCode === "BRL"
    ? transaction.amount
    : transaction.amountInAccountCurrency;
  const amount = Math.round(Math.abs(rawAmount ?? NaN) * 100) / 100;
  const date = isoDay(transaction.date);
  if (!Number.isFinite(amount) || amount <= 0 || amount >= 1e10 || !date) return null;

  return {
    user_id: mapping.user_id,
    account_id: mapping.account_id,
    external_id: transaction.id,
    provider_id: transaction.providerId?.trim() || null,
    description: transaction.description?.trim().slice(0, 300) || "Lançamento do cartão",
    amount,
    type: transaction.type === "DEBIT" ? "expense" : "income",
    payment_method: mapping.payment_method,
    date,
    invoice_due_date: dueDate,
  };
}

export async function verifyPluggySignature(raw: string, header: string, secret: string, now = Date.now()) {
  const timestamp = /(?:^|,)\s*t=(\d{1,12})(?=,|$)/.exec(header)?.[1];
  const digest = /(?:^|,)\s*v1=([a-f0-9]{64})(?=,|$)/.exec(header)?.[1];
  if (!timestamp || !digest || !secret || Math.abs(Math.floor(now / 1000) - Number(timestamp)) > 300) return false;
  const encoder = new TextEncoder();
  const key = await crypto.subtle.importKey("raw", encoder.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["verify"]);
  const signature = Uint8Array.from(digest.match(/../g)!, (pair) => Number.parseInt(pair, 16));
  return crypto.subtle.verify("HMAC", key, signature, encoder.encode(timestamp + "." + raw));
}
