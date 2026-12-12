import { expect, test } from "@playwright/test";
import { TEST_USER } from "./test-user.ts";

test("health is green", async ({ request }) => {
  const response = await request.get("/api/health");
  expect(response.status()).toBe(200);
  const health = await response.json();
  expect(health).toMatchObject({
    status: "ok",
    database: { ok: true, upToDate: true },
    runner: { ok: true, worker: "cos-runner" },
  });
});

test("sign in, see the shell, health is green, run the hello Workflow", async ({ page }) => {
  await page.goto("/");
  await expect(page).toHaveURL(/\/sign-in/);

  await page.getByLabel("Email").fill(TEST_USER.email);
  await page.getByLabel("Password").fill(TEST_USER.password);
  await page.getByRole("button", { name: "Sign in" }).click();

  // The shell: the top bar with Today and the product's slices (stage 86), the sidebar, the
  // signed-in user menu and the first screen, Today (stage 79 step 8).
  await expect(page).toHaveURL(/\/$/);
  await expect(page.getByRole("heading", { level: 1, name: "Today" })).toBeVisible();
  const bar = page.getByTestId("app-header");
  await expect(bar.getByTestId("slice-link-today")).toHaveAttribute("aria-current", "page");
  await expect(bar.getByTestId("slice-link-bookings")).toBeVisible();
  await expect(page.getByTestId("places-nav-across").getByTestId("place-nav-people")).toBeVisible();
  await expect(page.getByTestId("user-menu")).toContainText(TEST_USER.name);
  // The machinery is in no menu (U14, stage 79 step 6): System status is reached by its address
  // and by search.
  await expect(
    page.getByLabel("Main navigation").getByRole("link", { name: "System status" }),
  ).toHaveCount(0);

  // Theme toggle from the user menu. Retry the first click: in dev the page can still be
  // hydrating when the shell becomes visible.
  await expect(async () => {
    await page.getByTestId("user-menu").click();
    await expect(page.getByRole("menuitem", { name: "Theme" })).toBeVisible({ timeout: 1_000 });
  }).toPass({ timeout: 20_000 });
  await page.getByRole("menuitem", { name: "Theme" }).click();
  await page.getByRole("menuitemradio", { name: "Dark" }).click();
  await expect(page.locator("html")).toHaveClass(/dark/);
  // The library's dark mode too, which a product's theme reads (ADR 1041 as amended 2026-12-11).
  await expect(page.locator("html")).toHaveAttribute("data-theme", "Dark");
  await page.keyboard.press("Escape");

  // System status: health is green, and the runner's Workflow completes.
  await page.goto("/status");
  // The page is drawn on the server: a click before it hydrates does nothing.
  await expect(page.locator("html[data-hydrated]")).toBeAttached({ timeout: 30_000 });
  await expect(page.getByTestId("status-overall")).toHaveAttribute("data-ok", "true");
  await expect(page.getByTestId("status-database")).toHaveAttribute("data-ok", "true");
  await expect(page.getByTestId("status-runner")).toHaveAttribute("data-ok", "true");

  await page.getByRole("button", { name: "Run workflow" }).click();
  await expect(page.getByTestId("workflow-status")).toContainText("Hello, smoke test!", {
    timeout: 30_000,
  });
});

test("signed-out requests are turned away", async ({ request }) => {
  const page = await request.get("/status", { maxRedirects: 0 });
  expect(page.status()).toBe(302);
  expect(page.headers().location).toContain("/sign-in");
});
