import { expect, test } from "@playwright/test";

test("opens the Pluggy review through the profile on desktop and mobile", async ({ page }) => {
  const user = { id: "707781c6-9ac3-449a-a818-f7e46b4c1804", email: "audit@example.test", user_metadata: {} };
  const sample = [
    { id: "purchase", description: "Compra no cartão", amount: 79.9 },
    { id: "duplicate", description: "Compra já lançada", amount: 20 },
    { id: "discard", description: "Ajuste do emissor", amount: 10 },
  ].map((row) => ({
    ...row, user_id: user.id, date: "2026-11-26", invoice_due_date: "2026-12-05",
    type: "expense", payment_method: "Meu cartão", category: null,
    original_date: "2026-11-26", original_description: row.description, original_amount: row.amount,
  }));
  const rows = new Map(sample.map((row) => [row.id, row]));
  const transactions = [{
    id: "manual", description: "Compra manual", amount: 20, date: "2026-11-26",
    type: "expense", payment_method: "Meu cartão", is_paid: true, category: "Mercado",
    user_id: user.id, created_at: "2026-11-26T13:00:00Z", invoice_due_date: "2026-12-05",
  }];
  let savedMapping: { accountId: string; paymentMethod: string; lastSyncedAt: string | null } | null = null;
  const actions: string[] = [];
  let ledgerMutations = 0;

  await page.setViewportSize({ width: 1440, height: 900 });
  await page.clock.setFixedTime(new Date("2026-12-01T15:00:00Z"));
  await page.addInitScript((sessionUser) => {
    localStorage.setItem("sb-nix-audit-auth-token", JSON.stringify({
      user: sessionUser, access_token: "fake-access", refresh_token: "fake-refresh",
      expires_at: Math.floor(Date.now() / 1000) + 3600,
    }));
  }, user);
  await page.route("https://fonts.googleapis.com/**", (route) => route.abort());
  await page.route("https://fonts.gstatic.com/**", (route) => route.abort());
  await page.route("https://nix-audit.invalid/**", (route) => {
    const { pathname, searchParams } = new URL(route.request().url());
    if (pathname.endsWith("/user_settings")) {
      return route.fulfill({ json: {
        user_id: user.id, display_name: "Auditoria", payment_methods: ["Meu cartão"],
        payment_method_configs: [{ id: "card", name: "Meu cartão", type: "card" }],
        categories_expense: ["Mercado"], categories_income: ["Outros"],
      } });
    }
    if (pathname.endsWith("/transactions")) {
      if (route.request().method() !== "GET") ledgerMutations += 1;
      return route.fulfill({ json: searchParams.has("or") ? [] : transactions });
    }
    if (pathname.endsWith("/pluggy_imports")) {
      const headers = {
        "Content-Range": rows.size ? `0-${rows.size - 1}/${rows.size}` : "*/0",
        "Access-Control-Expose-Headers": "Content-Range",
      };
      return route.fulfill({ headers, json: [...rows.values()] });
    }
    if (pathname.endsWith("/pluggy-pilot")) {
      const body = route.request().postDataJSON();
      if (body.action === "status") return route.fulfill({ json: { available: true } });
      if (body.action === "accounts") return route.fulfill({ json: {
        cards: [{ id: "card", name: "Cartão do banco", lastFour: "1234" }], mapping: savedMapping,
      } });
      if (body.action === "map") {
        savedMapping = { accountId: body.accountId, paymentMethod: body.paymentMethod, lastSyncedAt: null };
        return route.fulfill({ json: { saved: true } });
      }
      return route.fulfill({ json: { imported: 0 } });
    }
    if (pathname.endsWith("/review_pluggy_import")) {
      const body = route.request().postDataJSON();
      actions.push(body.p_action);
      if (body.p_action === "save") rows.set(body.p_id, { ...rows.get(body.p_id)!, ...body.p_draft });
      else rows.delete(body.p_id);
      if (body.p_action === "approve") {
        transactions.push({ ...transactions[0], ...body.p_draft, id: "approved", is_paid: false });
      }
      if (body.p_action === "link") expect(body.p_transaction_id).toBe("manual");
      return route.fulfill({ json: body.p_action === "approve" ? "approved" : null });
    }
    return route.fulfill({ json: [] });
  });

  await page.goto("/transactions", { waitUntil: "domcontentloaded" });
  const sidebar = page.getByRole("complementary");
  await expect(sidebar.getByRole("button", { name: "Transações", exact: true })).toBeVisible();
  await expect(sidebar.getByText("Transações pendentes", { exact: true })).toHaveCount(0);
  await sidebar.getByText("Auditoria", { exact: true }).click();
  const profile = page.getByRole("dialog", { name: "Perfil" });
  await profile.getByRole("link", { name: "Gerenciar" }).click();
  const main = page.getByRole("main");
  await expect(main.getByRole("heading", { name: "Transações pendentes" })).toBeVisible();
  await main.getByRole("combobox", { name: "Cartão no Meu Pluggy" }).click();
  await page.getByRole("option", { name: /Cartão do banco/ }).click();
  await main.getByRole("combobox", { name: "Método de pagamento no Nix" }).click();
  await page.getByRole("option", { name: "Meu cartão" }).click();
  await main.getByRole("button", { name: "Vincular cartão" }).click();
  await expect(main.getByRole("button", { name: "Buscar agora" })).toBeEnabled();

  await main.getByRole("button", { name: /Compra no cartão/ }).click();
  const review = page.getByRole("dialog", { name: "Revisar lançamento" });
  await expect(review.getByRole("button", { name: "Aprovar" })).toBeDisabled();
  await review.getByRole("textbox", { name: "Descrição" }).fill("Compra revisada");
  await review.getByRole("textbox", { name: "Valor (R$)" }).fill("80,50");
  await review.getByRole("combobox", { name: "Categoria" }).click();
  await page.getByRole("option", { name: "Mercado" }).click();
  await review.getByRole("button", { name: "Salvar rascunho" }).click();
  await main.getByRole("button", { name: /Compra revisada/ }).click();
  await expect(review.getByRole("textbox", { name: "Valor (R$)" })).toHaveValue("80,5");
  await review.getByRole("button", { name: "Aprovar" }).click();
  await expect(main.getByRole("button", { name: /Compra revisada/ })).toHaveCount(0);

  await main.getByRole("button", { name: /Compra já lançada/ }).click();
  await review.getByRole("combobox", { name: "Possível lançamento existente" }).click();
  await page.getByRole("option", { name: /Compra manual/ }).click();
  await review.getByRole("button", { name: "Vincular lançamento" }).click();
  await main.getByRole("button", { name: /Ajuste do emissor/ }).click();
  await review.getByRole("button", { name: "Descartar", exact: true }).click();
  await review.getByRole("button", { name: "Confirmar descarte" }).click();
  await expect(main.getByText("Nenhum lançamento aguardando revisão.")).toBeVisible();
  await main.getByRole("button", { name: "Buscar agora" }).click();
  await expect(main.getByText("Nenhum lançamento aguardando revisão.")).toBeVisible();

  await page.setViewportSize({ width: 375, height: 812 });
  await main.getByRole("link", { name: "Voltar às transações" }).click();
  await expect(main.getByRole("button", { name: /Compra revisada/ })).toBeVisible();
  await main.getByRole("button", { name: /Compra revisada/ }).click();
  await expect(page.getByRole("dialog", { name: "Compra revisada" }).getByRole("checkbox", { name: "Pago" })).not.toBeChecked();
  await page.keyboard.press("Escape");
  await expect(main.getByRole("link", { name: "Transações pendentes" })).toHaveCount(0);
  await page.getByRole("navigation", { name: "Menu" }).getByRole("button", { name: "Perfil" }).click();
  await profile.getByRole("link", { name: "Gerenciar" }).click();
  await expect(main.getByRole("heading", { name: "Transações pendentes" })).toBeVisible();
  expect(actions).toEqual(["save", "approve", "link", "discard"]);
  expect(ledgerMutations).toBe(0);
});
