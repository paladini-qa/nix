import { expect, test } from "@playwright/test";

test("abre as despesas do painel, filtra por pagamento e concilia as assinaturas", async ({ page }) => {
  test.setTimeout(90_000);
  const user = { id: "707781c6-9ac3-449a-a818-f7e46b4c1804", email: "audit@example.test", user_metadata: {} };
  const methods = [{ id: "pix", name: "Pix", type: "cash" }, { id: "card", name: "Azul", type: "card" }];
  const transactions = [
    { description: "Compra recente", date: "2026-11-20", amount: 75, category: "Food", is_paid: true },
    { description: "Compra anterior", date: "2026-10-26", amount: 121, category: "Food", payment_method: "Azul", invoice_due_date: "2026-11-05" },
    { description: "Assinatura mensal", date: "2026-11-08", amount: 35, category: "Subscriptions", is_recurring: true, frequency: "monthly" },
    { description: "Assinatura anual", date: "2026-12-05", amount: 120, category: "Subscriptions", is_recurring: true, frequency: "yearly" },
    { description: "Compra mesmo dia mais nova", date: "2026-11-20", amount: 25, category: "Food" },
  ].map((tx, index) => ({
    id: `00000000-0000-4000-8000-${String(index).padStart(12, "0")}`,
    user_id: user.id, type: "expense", payment_method: "Pix", is_paid: false,
    created_at: `2026-11-23T12:00:0${index}Z`, ...tx,
  }));

  await page.setViewportSize({ width: 1440, height: 900 });
  await page.clock.setFixedTime(new Date("2026-11-05T15:00:00Z"));
  await page.addInitScript((sessionUser) => {
    localStorage.setItem("sb-nix-audit-auth-token", JSON.stringify({
      user: sessionUser, access_token: "fake", refresh_token: "fake",
      expires_at: Math.floor(Date.now() / 1000) + 3600,
    }));
  }, user);
  await page.route("https://fonts.googleapis.com/**", (route) => route.abort());
  await page.route("https://fonts.gstatic.com/**", (route) => route.abort());
  await page.route("https://nix-audit.invalid/**", (route) => {
    const { pathname, searchParams } = new URL(route.request().url());
    if (pathname.endsWith("/user_settings")) return route.fulfill({ json: {
      user_id: user.id, display_name: "Auditoria", categories_expense: ["Food", "Subscriptions", "Housing"],
      categories_income: ["Salary"], payment_methods: methods.map((method) => method.name), payment_method_configs: methods,
    } });
    if (pathname.endsWith("/transactions")) return route.fulfill({ json: searchParams.has("or") ? [] : transactions });
    return route.fulfill({ json: [] });
  });

  await page.goto("/dashboard", { waitUntil: "domcontentloaded" });
  const main = page.getByRole("main");
  const recent = main.getByRole("region", { name: "Lançamentos recentes" });
  const method = main.getByRole("region", { name: "Despesas por método de pagamento" });
  const category = main.getByRole("region", { name: "Despesas por categoria", exact: true });
  await expect(method.getByRole("button", { name: "Ver despesas de Azul" })).toContainText(/R\$\s*121,00/);
  await expect.poll(async () => {
    const [recentBox, methodBox, categoryBox] = await Promise.all([
      recent.boundingBox(), method.boundingBox(), category.boundingBox(),
    ]);
    return recentBox && methodBox && categoryBox
      && Math.abs(recentBox.y - methodBox.y) <= 1
      && Math.abs(recentBox.y + recentBox.height - categoryBox.y - categoryBox.height) <= 1;
  }).toBe(true);
  await method.getByRole("button", { name: "Ver despesas de Azul" }).click();
  const detail = page.getByRole("dialog", { name: "Azul" });
  await expect(detail.getByText("Compra anterior")).toBeVisible();
  await expect(detail.getByText("Compra recente", { exact: true })).toHaveCount(0);
  await detail.getByRole("button", { name: "Fechar transações" }).click();

  await category.getByRole("button", { name: "Ver despesas de Alimentação" }).click();
  const categoryDetail = page.getByRole("dialog", { name: "Alimentação" });
  await expect(categoryDetail.getByText("Compra anterior")).toBeVisible();
  await expect(categoryDetail.getByText("Compra recente", { exact: true })).toBeVisible();
  await expect(categoryDetail.getByText("Assinatura mensal", { exact: true })).toHaveCount(0);
  await categoryDetail.getByRole("button", { name: "Fechar transações" }).click();
  const expenseSlice = main.locator(".recharts-pie-sector path.recharts-sector").first();
  await expect(expenseSlice).toBeVisible();
  await expenseSlice.dispatchEvent("click");
  await expect(categoryDetail.getByText("Compra anterior")).toBeVisible();
  await categoryDetail.getByRole("button", { name: "Fechar transações" }).click();

  const nav = page.getByRole("complementary");
  await nav.getByRole("button", { name: "Transações", exact: true }).click();
  const grid = main.getByRole("table", { name: "Transações", exact: true });
  const rows = grid.locator("tbody").getByRole("row");
  await expect(rows.nth(0)).toContainText("Compra mesmo dia mais nova");
  await expect(rows.nth(1)).toContainText("Compra recente");
  await expect(rows.last()).toContainText("Compra anterior");
  await grid.getByRole("button", { name: "Pago: Todas" }).click();
  await expect(rows).toHaveCount(1);
  await expect(rows.first()).toContainText("Compra recente");
  await grid.getByRole("button", { name: "Pago: Pagas" }).click();
  await expect(rows).toHaveCount(3);
  await expect(rows.filter({ hasText: "Compra recente" })).toHaveCount(0);
  await grid.getByRole("button", { name: "Pago: Não pagas" }).click();
  await expect(rows).toHaveCount(4);

  await nav.getByRole("button", { name: "Categorias", exact: true }).click();
  await expect(main.getByRole("heading", { name: "Distribuição de despesas" })).toBeVisible();
  const categories = main.getByRole("table", { name: "Categorias de despesa" });
  await expect(categories.getByRole("row", { name: /Alimentação/ })).toContainText(/R\$\s*221,00/);
  await categories.getByRole("button", { name: "Alimentação", exact: true }).click();
  await expect(main.getByRole("table", { name: "Transações" }).getByText("Compra anterior")).toBeVisible();

  await nav.getByRole("button", { name: "Assinaturas", exact: true }).click();
  await expect(main.getByText("Total mensal · Nov", { exact: true }).locator("..")).toContainText(/R\$\s*35,00/);
  await expect(main.getByText("Projeção anual", { exact: true }).locator("..")).toContainText(/R\$\s*190,00/);

  await page.setViewportSize({ width: 375, height: 812 });
  await page.getByRole("banner").getByRole("button", { name: /Selecionar mês/ }).click();
  await page.getByRole("button", { name: "Dez", exact: true }).click();
  await expect(main.getByText("Total mensal · Dez", { exact: true }).locator("..")).toContainText(/R\$\s*155,00/);
  await page.getByRole("navigation", { name: "Menu" }).getByRole("button", { name: "Painel", exact: true }).click();
  await expect(method.getByRole("button", { name: "Ver despesas de Pix" })).toBeVisible();
  await expect.poll(async () => {
    const [recentBox, methodBox] = await Promise.all([recent.boundingBox(), method.boundingBox()]);
    return recentBox && methodBox && recentBox.y + recentBox.height < methodBox.y;
  }).toBe(true);
  await method.getByRole("button", { name: "Ver despesas de Pix" }).click();
  const mobileDetails = page.getByRole("dialog", { name: "Pix" });
  await expect(mobileDetails.getByRole("button", { name: /Assinatura mensal/ })).toBeVisible();
  await expect(mobileDetails.getByRole("button", { name: /Assinatura anual/ })).toBeVisible();
});
