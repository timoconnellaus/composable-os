// Stage 79 step 11 (ADR 1000 decision 7, U14, U15, U25): Settings is three sections in order:
// Your business (grouped like the menu, from `places.mine`), People and access, and Platform (the
// machinery, for admins). A pack's settings are edited under the place they are about; the list
// of what is installed is "Installed features"; a person's own preferences are in the account
// menu; every old settings URL still opens its page.
//
// The e2e server runs the crm preset: Deals' settings and its pipelines and stages are under
// Sales. The gym's Classes (Bookings' booking window) is proven at the host
// (packages/core/test/places.test.ts), and a role with nothing to change has no Settings entry.
import { expect, test } from "@playwright/test";
import { open, pressUntil } from "./helpers.ts";

test("Settings: your business by place, people and access, the platform, and your own preferences", async ({
  page,
}) => {
  await open(page, "/settings");
  const main = page.locator("#main");
  const sections = main.getByRole("region");
  await expect(sections).toHaveCount(3);
  await expect(sections.nth(0)).toHaveAccessibleName("Your business");
  await expect(sections.nth(1)).toHaveAccessibleName("People and access");
  await expect(sections.nth(2)).toHaveAccessibleName("Platform");
  // The machinery's words only in Platform: no "Extensions" anywhere (U14).
  await expect(main).not.toContainText("Extensions");
  // A person's own preferences are not here (U15).
  await expect(main.getByRole("link", { name: /^Voice/ })).toHaveCount(0);
  await expect(main.getByRole("link", { name: /^Notifications/ })).toHaveCount(0);

  // The business's own rules the host keeps are in Your business too, never in Platform: the
  // business as a whole first (General), agreements and kinds of note with the people.
  const business = sections.nth(0);
  await expect(business.getByRole("link").first()).toContainText("General");
  await expect(business.getByTestId("settings-place-people")).toContainText("Agreements");
  await expect(sections.nth(2).getByRole("link", { name: /^Agreements/ })).toHaveCount(0);
  await business.getByTestId("settings-place-settings").click();
  await page.getByTestId("settings-list-general").click();
  await expect(page).toHaveURL(/\/settings\/general$/);
  await open(page, "/settings");

  // Your business → Sales holds Deals' settings, edited there, and its set-up lists.
  await main.getByTestId("settings-place-sales").click();
  await expect(page).toHaveURL(/\/settings\/business\/sales$/);
  await expect(page.getByRole("heading", { level: 1, name: "Sales" })).toBeVisible();
  const deals = page.getByTestId("extension-settings-deals");
  await expect(deals.getByLabel("Default pipeline")).toHaveValue("New business");
  await expect(page.getByTestId("settings-list-deals.stage")).toBeVisible();
  await expect(page.getByTestId("settings-list-deals.pipeline")).toBeVisible();
  // Each card says what it governs (S2), never "Set up and change.".
  await expect(page.getByTestId("settings-list-deals.pipeline")).toContainText(
    "Your sales processes, each the stages its deals move through.",
  );
  await expect(page.getByText("Set up and change.")).toHaveCount(0);

  // Platform: what is installed, by its new name; its old URL still opens it.
  await open(page, "/settings");
  await main.getByTestId("settings-installed-features").click();
  await expect(page).toHaveURL(/\/settings\/extensions$/);
  await expect(page.getByRole("heading", { level: 1, name: "Installed features" })).toBeVisible();
  await open(page, "/settings");
  await main.getByRole("link", { name: /^System status/ }).click();
  await expect(page).toHaveURL(/\/status$/);

  // Search finds the business's own rules where they now sit, by the names they had.
  const palette = page.getByRole("dialog", { name: "Command palette" });
  await pressUntil(page, "ControlOrMeta+k", palette);
  await page.keyboard.type("Checklists");
  // The set-up page, under Settings (the rosterers' Checklists screen is found too).
  await palette
    .getByRole("option", { name: /Checklists/ })
    .filter({ hasText: "Settings" })
    .first()
    .click();
  await expect(page).toHaveURL(/\/settings\/checklists$/);

  // Your own preferences are in the account menu, at the URLs they always had.
  await page.getByTestId("user-menu").click();
  await page.getByRole("menuitem", { name: "Notifications" }).click();
  await expect(page).toHaveURL(/\/settings\/notifications$/);
  await open(page, "/settings/voice");
  await expect(page.getByRole("heading", { level: 1 }).first()).toBeVisible();
});
