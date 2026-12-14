import type { PaymentMethodConfig, Transaction } from "@/domain/entities";
import { generateRecurringTransactions, getRecurringOccurrenceValue } from "./recurringUtils";
import { getEffectiveReportDate } from "./transactionUtils";

export function isSubscriptionExpense(tx: Transaction): boolean {
  const category = tx.category.trim().toLowerCase();
  return tx.type === "expense" && (category === "subscriptions" || category === "assinaturas");
}

export function buildSubscriptionYear({
  transactions, paymentMethodConfigs, year, currentMonth, isCancelled,
}: {
  transactions: Transaction[];
  paymentMethodConfigs: PaymentMethodConfig[];
  year: number;
  currentMonth: string;
  isCancelled: (description: string) => boolean;
}) {
  const subscriptions = transactions.filter(isSubscriptionExpense);
  const totals = new Map<string, number>();
  const reportMonth = (tx: Transaction) => getEffectiveReportDate(tx, paymentMethodConfigs).slice(0, 7);
  const add = (month: string, amount: number) => totals.set(month, (totals.get(month) ?? 0) + Math.round(amount * 100));

  for (const tx of subscriptions) {
    if (tx.isVirtual || (tx.isRecurring && tx.excludedDates?.includes(tx.date))) continue;
    const month = reportMonth(tx);
    if (!month.startsWith(`${year}-`)) continue;
    const value = tx.isRecurring ? getRecurringOccurrenceValue(tx, tx.date) : tx;
    // Cancelled services retain their recorded history. Future generated charges are removed from the projection.
    if (month > currentMonth && (tx.isRecurring || tx.recurringGroupId) && !value.isPaid && isCancelled(tx.description)) continue;
    add(month, value.amount);
  }

  const months = Array.from({ length: 12 }, (_, index) => {
    const month = `${year}-${String(index + 1).padStart(2, "0")}`;
    for (const tx of generateRecurringTransactions(transactions, { month: index, year }, paymentMethodConfigs)) {
      if (!isSubscriptionExpense(tx) || reportMonth(tx) !== month) continue;
      if (tx.isPaid || (month >= currentMonth && !isCancelled(tx.description))) add(month, tx.amount);
    }
    return { month, totalInCents: totals.get(month) ?? 0 };
  });

  return { months, annualInCents: months.reduce((sum, month) => sum + month.totalInCents, 0) };
}
