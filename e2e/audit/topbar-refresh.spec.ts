import { expect, test } from "@playwright/test";
import { DEFAULT_PAYMENT_METHOD_CONFIGS } from "../../src/shared/constants";
import { BREAKPOINTS } from "../../src/shared/constants/layout";

test("recarrega dados da barra superior e preserva a tela e os filtros", async ({ page }) => {
  const user = { id: "707781c6-9ac3-449a-a818-f7e46b4c1804", email: "audit@example.test", user_metadata: {} };
  const transactions = [
    { id: "1", description: "Compra de novembro", date: "2026-11-03" },
    { id: "2", description: "Compra de outubro", date: "2026-10-03" },
  ].map((row) => ({
    user_id: user.id, amount: 80, type: "expense", category: "Food", payment_method: "Pix",
    is_paid: false, created_at: "2026-11-05T12:00:00Z", ...row,
  }));
  let pendingCount = 0;
  let delayResponse: Promise<void> | undefined;

  await page.setViewportSize({ width: 1280, height: 800 });
  await page.clock.setFixedTime(new Date("2026-11-05T15:00:00Z"));
  await page.addInitScript((sessionUser) => {
    localStorage.setItem("sb-nix-audit-auth-token", JSON.stringify({
      user: sessionUser, access_token: "fake-access", refresh_token: "fake-refresh",
      expires_at: Math.floor(Date.now() / 1000) + 3600,
    }));
  }, user);
  await page.route("https://fonts.googleapis.com/**", (route) => route.abort());
  await page.route("https://fonts.gstatic.com/**", (route) => route.abort());
  await page.route("https://nix-audit.invalid/**", async (route) => {
    const { pathname, searchParams } = new URL(route.request().url());
    if (pathname.endsWith("/user_settings")) {
      return route.fulfill({ json: {
        user_id: user.id, payment_method_configs: DEFAULT_PAYMENT_METHOD_CONFIGS,
      } });
    }
    if (pathname.endsWith("/transactions") && !searchParams.has("or")) {
      await delayResponse;
      return route.fulfill({ json: transactions });
    }
    if (pathname.endsWith("/pluggy_imports") && route.request().method() === "HEAD") {
      return route.fulfill({ status: 200, headers: {
        "Content-Range": pendingCount ? `0-${pendingCount - 1}/${pendingCount}` : "*/0",
        "Access-Control-Expose-Headers": "Content-Range",
      } });
    }
    return route.fulfill({ json: [] });
  });

  await page.goto("/transactions?origem=teste");
  const main = page.getByRole("main");
  const header = page.getByRole("banner");
  const refresh = header.getByRole("button", { name: "Recarregar dados" });
  await expect(main.getByText("Compra de novembro", { exact: true })).toBeVisible();

  const navigation = page.url();
  let pageLoads = 0;
  page.on("framenavigated", (frame) => { if (frame === page.mainFrame()) pageLoads += 1; });
  transactions[0].description = "Compra de novembro atualizada";
  pendingCount = 2;
  let proceed!: () => void;
  delayResponse = new Promise<void>((resolve) => { proceed = resolve; });
  await refresh.click();
  await expect(refresh).toHaveAttribute("aria-busy", "true");
  await expect(refresh).toBeDisabled();
  proceed();

  await expect(main.getByText("Compra de novembro atualizada", { exact: true })).toBeVisible();
  await expect(page.getByRole("complementary").getByLabel("2 para revisar")).toBeVisible();
  await expect(page.getByText("Dados atualizados.")).toBeVisible();
  await expect(refresh).toBeEnabled();

  await page.setViewportSize({ width: BREAKPOINTS.md, height: 800 });
  await expect(refresh).toBeInViewport({ ratio: 1 });
  await expect(header.getByRole("button", { name: "Nova", exact: true })).toBeInViewport({ ratio: 1 });

  await page.setViewportSize({ width: 320, height: 700 });
  await header.getByRole("button", { name: /Selecionar mês/ }).click();
  await page.getByRole("button", { name: "Out", exact: true }).click();
  await expect(main.getByRole("button", { name: /Compra de outubro/ })).toBeVisible();
  expect((await refresh.boundingBox())?.width).toBeGreaterThanOrEqual(44);
  expect(await header.evaluate((element) => element.scrollWidth)).toBeLessThanOrEqual(320);

  transactions[1].description = "Compra de outubro atualizada";
  await refresh.click();
  await expect(main.getByRole("button", { name: /Compra de outubro atualizada/ })).toBeVisible();
  await expect(header.getByRole("button", { name: /Selecionar mês, Out/ })).toBeVisible();
  await expect(page).toHaveURL(navigation);
  expect(pageLoads).toBe(0);
});
