// The one side menu on a phone (ADR 2700, U29, U46): the bar along the foot, the open
// area's pages in a row under the bar, and Menu, which holds everything; for each role.
import { expect, type Page, test } from "@playwright/test";
import { expectNoHorizontalScroll, open, staffAccount, unique, watchRefusals } from "../helpers.ts";
import { seedChangeSet } from "../mcp.ts";
import { byName } from "../names.ts";
import { expectReadable, made, mine, words } from "./frame.ts";

/** The bar holds the role's places in its order, each a finger's height, and nothing runs off. */
async function expectBar(page: Page): Promise<void> {
  const { side } = await mine(page);
  const labels = side.bar.map((key) => side.areas.find((a) => a.key === key)?.label ?? key);
  // A role whose bar holds all it has needs no Menu.
  if (side.more) labels.push("Menu");
  const items = byName(page, "part:foot-bar").locator('[data-cos^="part:foot-"]');
  await expect(items).toHaveCount(labels.length);
  expect(await byName(page, "part:foot-bar").textContent()).toBe(labels.join(""));
  expect(labels.length).toBeLessThanOrEqual(5);
  for (const height of await items.evaluateAll((all) =>
    all.map((item) => item.getBoundingClientRect().height),
  )) {
    expect(height).toBeGreaterThanOrEqual(44);
  }
  await expectNoHorizontalScroll(page);
}

test("an owner has the main places along the foot, and everything in Menu", {
  tag: "@phone",
}, async ({ page, baseURL }) => {
  // Something waits, so Today has its count in Menu.
  await open(page, "/");
  await seedChangeSet(page, baseURL ?? "");
  await open(page, "/");
  await expectBar(page);
  const { side } = await mine(page);
  const foot = byName(page, "part:foot-bar");
  await foot.getByRole("link", { name: /^Customers/ }).click();
  await expect(page).toHaveURL(/\/people/);

  // The area's pages in a row under the bar.
  const row = byName(page, "part:page-row");
  await expect(row).toHaveAccessibleName("Customers");
  expect(await words(row.getByRole("link"))).toEqual(
    side.areas.find((a) => a.key === "customers")?.pages.map((p) => p.label),
  );
  await row.getByRole("link", { name: "Organisations" }).click();
  await expect(row.getByRole("link", { name: "Organisations" })).toHaveAttribute(
    "aria-current",
    "page",
  );

  // The tabs under the row don't say the page's name again.
  await row.getByRole("link", { name: "Everyone" }).click();
  const tabs = page.getByTestId("place-tabs").getByRole("tab");
  await expect(tabs.first()).toHaveText("All");

  // Menu: every area's pages, read and closed by the keyboard, the focus back where it was.
  const button = byName(page, "part:foot-menu");
  await button.click();
  await expect(button).toHaveAttribute("aria-expanded", "true");
  const everything = byName(page, "part:phone-menu");
  for (const area of side.areas) {
    for (const { key, label } of area.pages) {
      const name = area.pages.length > 1 ? `menu-page-${key}` : `menu-area-${area.key}`;
      await expect(byName(everything, `part:${name}`), label).toHaveCount(1);
    }
  }
  await expect(byName(everything, "part:menu-area-today")).toHaveAccessibleName(
    /^Today, \d+\+? waiting$/,
  );
  await expectReadable(page, '[data-cos="part:phone-menu"]');
  await expectReadable(page, '[data-cos="part:foot-bar"]');
  await expectNoHorizontalScroll(page);
  await page.keyboard.press("Escape");
  await expect(everything).toHaveCount(0);
  await expect(button).toBeFocused();

  // Settings from Menu, its own menu from the row, and back to work.
  await button.click();
  await byName(everything, "part:menu-settings").click();
  await expect(everything).toHaveCount(0);
  await byName(page, "part:settings-row").click();
  await everything.getByRole("link", { name: "Business details" }).click();
  await expect(page).toHaveURL(/\/settings\/general/);
  await expectNoHorizontalScroll(page);
  await byName(page, "part:settings-row").click();
  await byName(everything, "part:menu-back").click();
  await expect(byName(page, "part:settings-row")).toHaveCount(0);

  // Add is a sheet; search is the magnifier.
  await byName(page, "part:side-add").click();
  await expect(page.getByRole("dialog", { name: "Add" })).toBeVisible();
  await byName(page, "part:side-add-task").click();
  await expect(page.getByRole("dialog", { name: "Add" })).toHaveCount(0);
  await expect(page.getByRole("dialog")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await byName(page, "part:open-search").click();
  const search = page.getByRole("dialog", { name: "Search" });
  await search.getByRole("combobox").fill("owes money");
  await byName(search, "part:side-search-result").first().click();
  await expect(byName(page, "part:page-row")).toHaveAccessibleName("Money");
});

test("a page's views are a row of buttons a finger presses, under its name", {
  tag: "@phone",
}, async ({ page }) => {
  await open(page, "/page/allBookings");
  await expect(page.locator("main [data-page-title]:visible")).toHaveText("All bookings");
  const views = byName(page, "part:page-views").getByRole("link");
  await expect(views.first()).toHaveText("Everything");
  for (const height of await views.evaluateAll((all) =>
    all.map((view) => view.getBoundingClientRect().height),
  )) {
    expect(height).toBeGreaterThanOrEqual(44);
  }
  await expectReadable(page, "#main");
  await expectNoHorizontalScroll(page);
  await views.filter({ hasText: "Weekly classes" }).click();
  await expect(page).toHaveURL(/\/x\/bookings\.series/);
  await expectNoHorizontalScroll(page);
  // Nothing by that name: said so, inside the menu.
  await open(page, "/page/nothing");
  await expect(page.getByText("This page isn’t here")).toBeVisible();
});

test("a list of several lists says when more of it could not be read, and keeps what it has", {
  tag: "@phone",
}, async ({ page }) => {
  const name = unique("Strength ");
  const type = await made(page, "bookings.classtype", { name });
  const series = () =>
    made(page, "bookings.series", {
      classType: type.id,
      weekdays: ["mon"],
      time: "12:00",
      length: 60,
      places: 6,
      firstDate: "2030-01-07",
      timezone: "UTC",
    });
  // One more than a list is read at a time; reading on from there fails.
  for (let i = 0; i < 51; i += 1) await series();
  await page.route("**/_serverFn/**", (route) => {
    const asked = `${decodeURIComponent(route.request().url())}${route.request().postData() ?? ""}`;
    return asked.includes("record.list") && asked.includes("cursor")
      ? route.abort()
      : route.continue();
  });
  await open(page, "/page/allBookings");
  const line = page
    .getByRole("listitem")
    .getByRole("link", { name: new RegExp(name) })
    .first();
  await expect(line).toBeVisible();
  await page.getByRole("button", { name: "Show more" }).click();
  await expect(page.getByText("Could not load more")).toBeVisible({ timeout: 30_000 });
  await expect(line).toBeVisible();
  await expect(page.getByRole("button", { name: "Try again" })).toBeVisible();
  await expectNoHorizontalScroll(page);
  await line.click();
  await expect(page).toHaveURL(/\/x\/bookings\.series\//);
});

test("the front desk and a coach have their own bar and menu", { tag: "@phone" }, async ({
  page,
  browser,
  baseURL,
}) => {
  const desk = await staffAccount(browser, page, baseURL ?? "", unique("Desk "), { phone: true });
  const coach = await staffAccount(browser, page, baseURL ?? "", unique("Coach "), {
    phone: true,
    packRole: "bookings.staffmember",
  });
  try {
    await open(desk.page, "/");
    await expectBar(desk.page);
    await byName(desk.page, "part:foot-menu").click();
    await expect(byName(desk.page, "part:menu-page-everyone")).toBeVisible();
    await expect(byName(desk.page, "part:menu-page-overdue")).toHaveCount(0);

    const watch = watchRefusals(coach.page);
    await open(coach.page, "/");
    const { side } = await mine(coach.page);
    await expectBar(coach.page);
    for (const key of side.bar) {
      const link = byName(coach.page, `part:foot-${key}`);
      await link.click();
      await expect(link).toHaveAttribute("aria-current", "page");
      await expectNoHorizontalScroll(coach.page);
    }
    await watch.settled();
    expect(watch.refused).toEqual([]);
  } finally {
    await desk.context.close();
    await coach.context.close();
  }
});
