import { describe, expect, it } from "vitest";
import type { PaymentMethodConfig, Transaction } from "@/domain/entities";
import { buildSubscriptionYear } from "@/domain/usecases/subscriptionSummary";

function expense(id: string, date: string, amount: number, fields: Partial<Transaction> = {}): Transaction {
  return { id, date, amount, description: id, category: "Subscriptions", paymentMethod: "Pix", type: "expense", createdAt: 0, ...fields };
}

describe("totais de assinaturas", () => {
  it("reconcilia vencimentos, recorrências materializadas e anuais em uma série de 12 meses", () => {
    const paymentMethodConfigs: PaymentMethodConfig[] = [
      { id: "card", name: "Cartão", type: "card", closingDay: 25, paymentDay: 30 },
    ];
    const transactions = [
      expense("mensal", "2026-10-27", 50, { paymentMethod: "Cartão", isRecurring: true, frequency: "monthly" }),
      expense("fatura", "2026-11-27", 55.25, { paymentMethod: "Cartão", recurringGroupId: "mensal" }),
      expense("anual", "2025-12-10", 120, { isRecurring: true, frequency: "yearly", category: "Assinaturas" }),
      expense("cancelada", "2026-07-15", 12, { isRecurring: true, frequency: "monthly" }),
      expense("pontual", "2026-12-20", 9.9),
      expense("outra", "2026-11-13", 70, { category: "Food" }),
    ];
    const result = buildSubscriptionYear({
      transactions, paymentMethodConfigs, year: 2026, currentMonth: "2026-11",
      isCancelled: (name) => name === "cancelada",
    });

    expect(result.months).toHaveLength(12);
    expect(result.months[6].totalInCents).toBe(1200);
    expect(result.months[9].totalInCents).toBe(0);
    expect(result.months[10].totalInCents).toBe(5000);
    expect(result.months[11].totalInCents).toBe(18515);
    expect(result.annualInCents).toBe(24715);
  });
});
