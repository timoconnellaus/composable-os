// The one side menu on a computer, switched on (ADR 2700, U25, U29): one journey for each role, and
// the keyboard's. The server is the fixture product's; what each role's menu holds is proven at the
// host (packages/core/test/side-menu.test.ts), and with the switch off every other spec draws the
// slices.
import { expect, test } from "@playwright/test";
import {
  createPerson,
  open,
  staffAccount,
  unique,
  waitForScreen,
  watchRefusals,
} from "../helpers.ts";
import { byName } from "../names.ts";
import { expectReadable, made, mine, words } from "./frame.ts";

test("an owner moves round by one menu that stays put", async ({ page }) => {
  await open(page, "/");
  const { side } = await mine(page);
  const menu = byName(page, "part:side-menu");
  const areas = menu.locator('[data-cos^="part:side-area-"]');
  await expect(areas).toHaveCount(side.areas.length);
  expect(await words(areas)).toEqual(side.areas.map((a) => expect.stringContaining(a.label)));
  await expect(page.getByTestId("slice-links")).toHaveCount(0);

  // An arrow shows an area's pages and goes nowhere, and hides them again.
  const arrow = menu.getByRole("button", { name: "Show what is in Money" });
  await expect(arrow).toHaveAttribute("aria-expanded", "false");
  await arrow.click();
  await expect(arrow).toHaveAttribute("aria-expanded", "true");
  await expect(byName(menu, "part:side-page-payments")).toBeVisible();
  await expect(page).toHaveURL(/\/$/);
  await arrow.click();
  await expect(byName(menu, "part:side-page-payments")).toHaveCount(0);

  // The area opens its first page, with its pages under it and no arrow; the areas have not moved.
  await byName(menu, "part:side-area-customers").click();
  await expect(page).toHaveURL(/\/people/);
  const everyone = byName(menu, "part:side-page-everyone");
  await expect(everyone).toHaveAttribute("aria-current", "page");
  await expect(menu.getByRole("button", { name: "Show what is in Customers" })).toHaveCount(0);
  await expect(areas).toHaveCount(side.areas.length);

  // A page of several things has them as tabs, and one entry in the menu.
  await byName(menu, "part:side-page-memberships").click();
  await expect(byName(menu, "part:side-page-memberships")).toHaveAttribute("aria-current", "page");
  await expect(page.getByTestId("place-tabs").getByRole("tab", { name: "Plans" })).toBeVisible();
  await page.getByTestId("place-tabs").getByRole("tab", { name: "Plans" }).click();
  await expect(byName(menu, "part:side-page-memberships")).toHaveAttribute("aria-current", "page");
});

test("a page is called what the menu calls it, from its first drawing", async ({ page }) => {
  const title = page.locator("main [data-page-title]:visible");
  // One of each: the app's own list, a pack's list, a page headed by its days, and a later tab.
  for (const [path, name] of [
    ["/people", "Everyone"],
    ["/x/memberships.membership", "Memberships"],
    ["/s/bookings/timetable", "Timetable"],
    ["/s/memberships/plans", "Plans and passes"],
  ] as const) {
    await open(page, path);
    await expect(title).toHaveText(name);
  }
  // The server draws the name too: a title doesn't change once the page is up.
  const drawn = await (await page.request.get("/people")).text();
  expect(drawn).toMatch(/data-page-title[^>]*>Everyone</);
});

test("a page made of several has one name and a button for each view", async ({ page }) => {
  const name = unique("Strength ");
  const type = await made(page, "bookings.classtype", { name });
  await made(page, "bookings.series", {
    classType: type.id,
    weekdays: ["mon"],
    time: "12:00",
    length: 60,
    places: 6,
    firstDate: "2030-01-07",
    timezone: "UTC",
  });
  await open(page, "/");
  await byName(page, "part:side-area-bookings").click();
  await byName(page, "part:side-page-allBookings").click();
  await expect(page).toHaveURL(/\/page\/allBookings/);
  const title = page.locator("main [data-page-title]:visible");
  const views = byName(page, "part:page-views");
  await expect(title).toHaveText("All bookings");
  await expect(page.getByTestId("place-tabs")).toHaveCount(0);
  await expect(views.getByRole("link", { name: "Everything" })).toHaveAttribute(
    "aria-current",
    "page",
  );
  // Everything is one list of them all; a line opens its record, whose way back is this page.
  const line = page.getByRole("row", { name: new RegExp(name) });
  await expect(line).toContainText("Weekly class");
  await expectReadable(page, "#main");
  await line.getByRole("link").first().click();
  await expect(page).toHaveURL(/\/x\/bookings\.series\//);
  await page.getByTestId("record-page").getByRole("link", { name: "All bookings" }).click();

  // Each button is a view of the same page: the name and the menu's line stay.
  await views.getByRole("link", { name: "Weekly classes" }).click();
  await expect(page).toHaveURL(/\/x\/bookings\.series/);
  await expect(title).toHaveText("All bookings");
  await views.getByRole("link", { name: /^Appointments to pay/ }).click();
  await expect(page).toHaveURL(/view=/);
  await expect(title).toHaveText("All bookings");
  await expect(byName(page, "part:side-page-allBookings")).toHaveAttribute("aria-current", "page");
});

test("who owes and the memberships to sort are one page", async ({ page }) => {
  await open(page, "/");
  const title = page.locator("main [data-page-title]:visible");
  const views = byName(page, "part:page-views");
  await byName(page, "part:side-area-money").click();
  await byName(page, "part:side-page-overdue").click();
  await expect(page).toHaveURL(/\/page\/overdue/);
  await expect(title).toHaveText("Overdue");
  await expect(views.getByRole("link", { name: "Owed" })).toHaveAttribute("aria-current", "page");
  // Who owes is this list itself: it has no button of its own.
  await expect(views.getByRole("link")).toHaveCount(2);
  await expectReadable(page, "#main");
  await views.getByRole("link", { name: "To sort" }).click();
  await expect(page).toHaveURL(/\/s\/memberships\/queue/);
  // Loaded, the screen draws its own heading: that too goes by the page's name.
  await expect(page.getByRole("button", { name: "Sign someone up" }).first()).toBeVisible();
  await expect(title).toHaveText("Overdue");
  await expect(byName(page, "part:side-page-overdue")).toHaveAttribute("aria-current", "page");
});

test("the settings of an area are one press away, and one press back", async ({ page }) => {
  await open(page, "/people");
  const menu = byName(page, "part:side-menu");
  await menu.getByRole("button", { name: "Show what is in Money" }).click();
  await byName(page, "part:area-settings").click();
  await expect(menu).toHaveAccessibleName("Settings");
  await expect(menu.getByRole("link", { name: "Members", exact: true })).toHaveAttribute(
    "aria-current",
    "page",
  );
  await expect(byName(menu, "part:side-areas")).toHaveCount(0);
  await expectReadable(page, '[data-cos="part:side-menu"]');
  await menu.getByRole("link", { name: "Business details" }).click();
  await expect(page).toHaveURL(/\/settings\/general/);
  await menu.getByRole("link", { name: "Back to work" }).click();
  await expect(menu).toHaveAccessibleName("Main");
  // What an arrow had opened is open still.
  await expect(byName(menu, "part:side-page-payments")).toBeVisible();
  await expect(byName(menu, "part:side-areas")).toBeVisible();
});

test("a record's way back names the page it was opened from", async ({ page }) => {
  const given = unique("Wren");
  const other = unique("Robin");
  await createPerson(page, { given: other });
  await open(page, "/people");
  const id = await createPerson(page, { given });
  await open(page, "/people");
  await page.getByRole("link", { name: given }).first().click();
  await expect(page).toHaveURL(new RegExp(id));
  const back = page.getByTestId("record-page").getByRole("link", { name: "Everyone" });
  await expect(back).toBeVisible();
  // The browser's own back and forward keep each page's: it never names the page it is on.
  await open(page, `/people/${id}`);
  await expect(back).toBeVisible();
  await page.keyboard.press("ControlOrMeta+k");
  const search = page.getByRole("dialog", { name: "Search" });
  await search.getByRole("combobox").fill(other);
  await byName(search, "part:side-search-result").filter({ hasText: other }).first().click();
  await expect(page.getByRole("heading", { name: other }).first()).toBeVisible();
  await page.goBack();
  await expect(page.getByRole("heading", { name: given }).first()).toBeVisible();
  await expect(back).toBeVisible();
  await back.click();
  await expect(page).toHaveURL(/\/people\/?(\?.*)?$/);
});

test("search and Add are worked from the keyboard, and the menu read aloud", async ({ page }) => {
  await open(page, "/");
  const given = unique("Wren");
  await createPerson(page, { given });
  await open(page, "/");
  const menu = byName(page, "part:side-menu");
  await expect(byName(menu, "part:side-areas")).toBeVisible();
  await expectReadable(page, '[data-cos="part:app-header"]');
  await expectReadable(page, '[data-cos="part:side-menu"]');

  // From an area to its arrow by Tab, and the arrow by Enter; the focus stays on it.
  await byName(menu, "part:side-area-money").focus();
  await page.keyboard.press("Tab");
  const arrow = byName(menu, "part:side-toggle-money");
  await expect(arrow).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(arrow).toHaveAttribute("aria-expanded", "true");
  await page.keyboard.press("Tab");
  await expect(byName(menu, "part:side-page-overdue")).toBeFocused();

  const search = page.getByRole("dialog", { name: "Search" });
  const results = byName(search, "part:side-search-result");
  const find = async (query: string) => {
    await expect(async () => {
      if (!(await search.isVisible())) await page.keyboard.press("ControlOrMeta+k");
      await expect(search).toBeVisible({ timeout: 1_000 });
    }).toPass();
    await search.getByRole("combobox").fill(query);
  };
  // An old name finds the page under its new one, and says where it lives.
  await find("owes money");
  await expect(results.first()).toContainText("Overdue");
  await expect(results.first()).toContainText("Money");
  await expectReadable(page, '[role="dialog"]');
  await page.keyboard.press("Enter");
  await expect(search).toHaveCount(0);
  await expect(byName(menu, "part:side-page-overdue")).toHaveAttribute("aria-current", "page");
  // A setting, and a person.
  await find("holiday");
  await expect(results.first()).toContainText("Opening hours");
  await search.getByRole("combobox").fill(given);
  await expect(results.first()).toContainText(given);
  await page.keyboard.press("Escape");
  await expect(search).toHaveCount(0);

  await byName(page, "part:side-add").focus();
  await page.keyboard.press("Enter");
  await expect(byName(page, "part:side-add-customer")).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("dialog", { name: "New person" })).toBeVisible();
});

test("Add opens the form of what was asked for, from another list", async ({ page }) => {
  await open(page, "/x/shop.item");
  await expect(page.getByRole("button", { name: "New item" }).first()).toBeVisible();
  // As Add opens a list (`useAddAsked`): the fixture's own, Leads, is a feature these leave off.
  await page.evaluate(() =>
    window.history.pushState(
      { add: true, key: "added", __TSR_key: "added", __TSR_index: 1 },
      "",
      "/x/ticketing.event",
    ),
  );
  await expect(page.getByRole("dialog", { name: "New event" })).toBeVisible();
  await expect(page.getByRole("dialog", { name: "New item" })).toHaveCount(0);
});

test("search keeps what has no page, and says when records could not be searched", async ({
  page,
}) => {
  await open(page, "/");
  await byName(page, "part:open-palette").click();
  const search = page.getByRole("dialog", { name: "Search" });
  const box = search.getByRole("combobox");
  await box.fill("keyboard shortcuts");
  await expect(byName(search, "part:side-search-result").first()).toContainText(
    "Keyboard shortcuts",
  );
  await page.route("**", (route) =>
    route.request().postData()?.includes("search.global") ||
    route.request().url().includes("search.global")
      ? route.abort()
      : route.fallback(),
  );
  await box.fill(unique("nobody"));
  await expect(search.getByText("Couldn't search people and records. Try again.")).toBeVisible({
    timeout: 20_000,
  });
});

test("the front desk has its own menu, and finds the rest it may open by search", async ({
  page,
  browser,
  baseURL,
}) => {
  const desk = await staffAccount(browser, page, baseURL ?? "", unique("Desk "));
  try {
    await open(desk.page, "/");
    const { side } = await mine(desk.page);
    const menu = byName(desk.page, "part:side-menu");
    const areas = menu.locator('[data-cos^="part:side-area-"]');
    await expect(areas).toHaveCount(side.areas.length);
    await expect(byName(menu, "part:side-area-money")).toHaveCount(0);
    for (const area of side.areas) {
      for (const { key, label } of area.pages) {
        await byName(menu, `part:side-area-${area.key}`).click();
        if (area.pages.length > 1) await byName(menu, `part:side-page-${key}`).click();
        const name = area.pages.length > 1 ? `part:side-page-${key}` : `part:side-area-${area.key}`;
        await expect(byName(menu, name as `part:${string}`), label).toHaveAttribute(
          "aria-current",
          "page",
        );
      }
    }
    // Organisations is not in its menu, and it may open it.
    await byName(desk.page, "part:open-palette").click();
    const search = desk.page.getByRole("dialog", { name: "Search" });
    await search.getByRole("combobox").fill("organisations");
    await expect(byName(search, "part:side-search-result").first()).toContainText("Organisations");
    await desk.page.keyboard.press("Enter");
    await expect(desk.page).toHaveURL(/\/organisations/);
  } finally {
    await desk.context.close();
  }
});

test("a coach sees only a coach's pages, by the menu, by search and by Add", async ({
  page,
  browser,
  baseURL,
}) => {
  const coach = await staffAccount(browser, page, baseURL ?? "", unique("Coach "), {
    packRole: "bookings.staffmember",
  });
  try {
    const watch = watchRefusals(coach.page);
    await open(coach.page, "/");
    const { side, places } = await mine(coach.page);
    const menu = byName(coach.page, "part:side-menu");
    await expect(menu.locator('[data-cos^="part:side-area-"]')).toHaveCount(side.areas.length);
    await expect(byName(menu, "part:side-settings")).toHaveCount(0);

    // Every link of the frame is a page the role's places hold; each opens, and is refused nothing.
    const allowed = new Set(
      places.flatMap((p) => p.tabs.flatMap((t) => t.parts.map((part) => part.route.split("?")[0]))),
    );
    for (const area of side.areas) {
      const link = byName(menu, `part:side-area-${area.key}`);
      await link.click();
      for (const { key } of area.pages.length > 1 ? area.pages : []) {
        const entry = byName(menu, `part:side-page-${key}`);
        await entry.click();
        await expect(entry).toHaveAttribute("aria-current", "page");
        if (/\/s\//.test(coach.page.url())) await waitForScreen(coach.page);
      }
    }
    const hrefs = await coach.page
      .locator('[data-cos="part:side-menu"] a')
      .evaluateAll((links) => links.map((a) => new URL((a as HTMLAnchorElement).href).pathname));
    expect(hrefs.filter((href) => !allowed.has(href))).toEqual([]);

    // Search finds a coach's pages, and none of an owner's; it asks the host for no records.
    await byName(coach.page, "part:open-palette").click();
    const search = coach.page.getByRole("dialog", { name: "Search" });
    await search.getByRole("combobox").fill("timetable");
    await expect(byName(search, "part:side-search-result").first()).toContainText("Timetable");
    for (const owners of ["overdue", "users", "organisations", "settings"]) {
      await search.getByRole("combobox").fill(owners);
      await expect(search.getByText("No page by that name.")).toBeVisible();
    }
    await coach.page.keyboard.press("Escape");

    await byName(coach.page, "part:side-add").click();
    const adds = coach.page.locator('[data-cos^="part:side-add-"]');
    expect(await words(adds)).toEqual(side.add.map((a) => a.label));
    await watch.settled();
    expect(watch.refused).toEqual([]);

    // An owner's page, by its address: not a coach's to open.
    await coach.page.goto("/tasks");
    await expect(coach.page.getByTestId("not-found")).toContainText("Page not found");
  } finally {
    await coach.context.close();
  }
});
