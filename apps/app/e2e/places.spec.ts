// The menu's pages and their tabs, over the routes that exist (stage 79 step 6, ADR 1000; the side
// menu, ADR 2700), the machinery in no line of it, and all of it found by search. This server runs
// hosts/fixture, so its product is the fixture (stage 92 Part D); its whole menu, and a coach's, is
// proven at the host (packages/core/test/places.test.ts), and the frame in e2e/side-menu.
import { expect, test } from "@playwright/test";
import { isPhone, open, openPlace, placeTabs, pressUntil } from "./helpers.ts";
import { byName } from "./names.ts";
import { mine } from "./side-menu/frame.ts";

test("an admin's menu opens each page over the routes that exist, and has no machinery in it", {
  tag: "@phone",
}, async ({ page }) => {
  await open(page, "/");
  // No machinery in any line (U14): each is reached by its address and by search.
  if (isPhone(page)) await byName(page, "part:foot-menu").click();
  const menu = byName(page, isPhone(page) ? "part:phone-menu" : "part:side-menu");
  await expect(menu).toBeVisible();
  for (const name of ["Extensions", "System status", "Assistant", "Trash", "Automations"]) {
    await expect(menu.getByRole("link", { name, exact: true })).toHaveCount(0);
  }
  if (isPhone(page)) await page.keyboard.press("Escape");

  // Everyone's tabs: To review opens Suggested contacts.
  await openPlace(page, "people");
  await expect(page).toHaveURL(/\/people$/);
  await expect(placeTabs(page).first()).toHaveText("All");
  await openPlace(page, "people", "To review");
  await expect(page).toHaveURL(/\/suggested-contacts$/);
  if (!isPhone(page)) {
    await expect(byName(page, "part:side-page-everyone")).toHaveAttribute("aria-current", "page");
  }
  // A page of one tab has no strip; Today is the first screen.
  await openPlace(page, "organisations");
  await expect(page).toHaveURL(/\/organisations$/);
  await expect(page.getByTestId("place-tabs")).toHaveCount(0);
  await openPlace(page, "today");
  await expect(page).toHaveURL(/\/$/);
  await expect(page.getByRole("heading", { level: 1, name: "Today" })).toBeVisible();
});

test("search finds every page, tab and settings page, each by the name it had before", async ({
  page,
}) => {
  await open(page, "/");
  const palette = page.getByRole("dialog", { name: "Search" });
  const search = async (words: string) => {
    if (!(await palette.isVisible())) await pressUntil(page, "ControlOrMeta+k", palette);
    const input = palette.getByRole("combobox");
    await input.fill(words);
  };
  const { side } = await mine(page);
  // Every page of the menu (U16).
  for (const { label } of side.areas.flatMap((area) => area.pages)) {
    await search(label);
    await expect(palette.getByRole("option").filter({ hasText: label }).first()).toBeVisible();
  }
  // A tab by the names its parts had: "duplicates" finds To review, held in People.
  await search("duplicates");
  await expect(palette.getByRole("option", { name: /^To review/ })).toBeVisible();
  // A set-up list in Settings → Your business, by its own name: Deals' pipelines (Jobs, when
  // installed, has pipelines of its own).
  await search("pipelines");
  await expect(palette.getByRole("option", { name: /Pipelines.*Sales/ })).toBeVisible();
  // The machinery is in no menu, and still found (U14, U16).
  await search("system status");
  await expect(palette.getByRole("option", { name: /System status/ })).toBeVisible();

  // To review shows its parts one under another: Suggested contacts, then Duplicates.
  await search("suggested contacts");
  await palette.getByRole("option", { name: /^To review/ }).click();
  await expect(palette).toBeHidden();
  await expect(page).toHaveURL(/\/suggested-contacts$/);
  await expect(page.getByRole("heading", { level: 1, name: "To review" })).toBeVisible();
  const parts = page.getByTestId("later-parts");
  await expect(parts.getByRole("heading", { level: 2, name: "Duplicates" })).toBeVisible();
  await expect(placeTabs(page).filter({ hasText: /^To review$/ })).toHaveAttribute(
    "aria-selected",
    "true",
  );
});
