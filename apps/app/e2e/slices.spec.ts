// The frame (stage 86 Part C, ADR 1080 decision 3): an admin lands on Today, with Today and the
// links to their slices across the top; the open one is marked, a slice where something waits has
// a dot named with its count, and Today's sidebar is the places across the business. A slice's
// link opens its home; its sidebar is Home, its places and "<Slice> settings", which opens one
// section at a time. On a phone the links are one row that scrolls sideways, each 44px tall.
//
// This server runs hosts/crm (CI), or the product a checkout's .dev.vars names (`COS_PRODUCT`,
// often the gym). The packs the global setup installs add slices of their own after the CRM's one
// (Part B: an addition adds a slice), so the admin sees several either way, and what the links
// show is checked against the host's answer (`places.mine`). A person who sees one slice has no
// links: the gym's coach (the product's `coach` menu: Gym), or on the CRM with these packs a door
// account (Team, its procedures to read). That a coach of the gym and the CRM alone see one slice
// is also proven at the host (packages/core/test/places.test.ts).
import { expect, type Page, test } from "@playwright/test";
import {
  expectNoHorizontalScroll,
  isPhone,
  type MyMenu,
  myMenu,
  open,
  staffAccount,
  unique,
} from "./helpers.ts";

/** The smallest target a thumb can hit (U10). */
const TARGET = 44;

/** How much waits in each slice, from the answer the dots are drawn from. */
async function waiting(page: Page): Promise<Map<string, number>> {
  const response = await page.request.post("/api/v1/op/today.get", {
    data: {},
    headers: { "idempotency-key": crypto.randomUUID() },
  });
  expect(response.status()).toBe(200);
  const body = (await response.json()) as { data: { slices: { key: string; waiting: number }[] } };
  return new Map(body.data.slices.map((s) => [s.key, s.waiting]));
}

/** Every link across the top's name: those shown, then those under More. */
async function topLinks(page: Page): Promise<string[]> {
  const bar = page.getByTestId("slice-links");
  const shown = await bar
    .locator("> a")
    .evaluateAll((links) => links.map((l) => l.getAttribute("data-testid") ?? ""));
  const more = bar.getByTestId("slice-links-more");
  if ((await more.count()) === 0) return shown;
  await more.click();
  const hidden = await page
    .getByRole("menu")
    .locator("a[data-testid]")
    .evaluateAll((links) => links.map((l) => l.getAttribute("data-testid") ?? ""));
  await page.keyboard.press("Escape");
  return [...shown, ...hidden];
}

test("an admin lands on Today, opens a slice's home and its settings from the links across the top", async ({
  page,
}) => {
  await open(page, "/");
  const menu: MyMenu = await myMenu(page);
  await expect(page.getByRole("heading", { level: 1, name: "Today" })).toBeVisible();
  const bar = page.getByTestId("slice-links");
  // The admin of this host sees several slices (the comment at the top says why).
  expect(menu.slices.length).toBeGreaterThan(1);
  await expect(bar.getByTestId("frame-today")).toBeVisible();

  // Today and every slice, in the product's order; Today is the page open.
  expect(await topLinks(page)).toEqual([
    "frame-today",
    ...menu.slices.map((s) => `slice-link-${s.key}`),
  ]);
  await expect(bar.getByTestId("frame-today")).toHaveAttribute("aria-current", "page");
  // A dot where something waits, its count in the link's name (a dot, not a number).
  const counts = await waiting(page);
  for (const slice of menu.slices) {
    const link = bar.getByTestId(`slice-link-${slice.key}`);
    if ((await link.count()) === 0) continue;
    const n = counts.get(slice.key) ?? 0;
    if (n > 0) {
      await expect(link).toHaveAccessibleName(`${slice.label}, ${n} waiting`);
      await expect(link.locator("[data-slice-dot]")).toHaveCount(1);
    } else {
      await expect(link.locator("[data-slice-dot]")).toHaveCount(0);
    }
  }
  // On Today, the sidebar is the places across the business only.
  await expect(page.getByTestId("places-nav").getByRole("link")).toHaveCount(0);
  await expect(page.getByTestId("places-nav-across").getByRole("link")).toHaveText(
    menu.across.map((p) => p.label),
  );

  // A slice with settings: its link opens its home, marked as open.
  const slice = menu.slices.find((s) => s.settingsRoute) ?? menu.slices[0];
  if (!slice) throw new Error("no slice");
  const link = bar.getByTestId(`slice-link-${slice.key}`);
  if ((await link.count()) > 0) await link.click();
  else {
    await bar.getByTestId("slice-links-more").click();
    await page.getByRole("menu").getByTestId(`slice-link-${slice.key}`).click();
  }
  await expect(page).toHaveURL(new RegExp(`/home/${slice.key}$`));
  await expect(page.getByRole("heading", { level: 1, name: slice.label })).toBeVisible();
  await expect(bar.getByTestId("frame-today")).not.toHaveAttribute("aria-current", "page");
  // Its menu: Home, its places, then its settings last; then the places across.
  await expect(page.getByTestId("places-nav").getByRole("link")).toHaveText([
    "Home",
    ...slice.places.map((p) => p.label),
    ...(slice.settingsRoute ? [`${slice.label} settings`] : []),
  ]);
  await expect(page.getByTestId(`slice-home-${slice.key}`).getByRole("link")).toHaveAttribute(
    "aria-current",
    "page",
  );

  // Its settings: one section at a time, the sections listed beside it.
  if (slice.settingsRoute) {
    await page.getByTestId(`slice-settings-${slice.key}`).getByRole("link").click();
    await expect(page).toHaveURL(new RegExp(`/settings/business/${slice.key}`));
    await expect(
      page.getByRole("heading", { level: 1, name: `${slice.label} settings` }),
    ).toBeVisible();
    const sections = page.getByRole("navigation", { name: "Sections" }).getByRole("button");
    await expect(sections.first()).toHaveAttribute("aria-current", "true");
    if ((await sections.count()) > 1) {
      await sections.nth(1).click();
      await expect(sections.nth(1)).toHaveAttribute("aria-current", "true");
      await expect(page).toHaveURL(/section=/);
    }
    await expect(page.getByTestId(`slice-settings-${slice.key}`).getByRole("link")).toHaveAttribute(
      "aria-current",
      "page",
    );
  }
  await expectNoHorizontalScroll(page);
});

test("a person who sees one slice (the gym's coach) has no links across the top: Today and the slice's menu are the sidebar", async ({
  page,
  browser,
  baseURL,
}) => {
  // The role that sees one slice on this host's product (the comment at the top says which).
  const preset = await page.request
    .post("/api/v1/op/places.mine", {
      data: {},
      headers: { "idempotency-key": crypto.randomUUID() },
    })
    .then(async (r) => ((await r.json()) as { data: { preset: string | null } }).data.preset);
  const coach = await staffAccount(browser, page, baseURL ?? "", unique("Coach "), {
    packRole: preset === "gym" ? "bookings.coach" : "ticketing.door",
  });
  try {
    const menu = await myMenu(coach.page);
    expect(menu.slices.map((s) => s.key)).toHaveLength(1);
    const slice = menu.slices[0];
    if (!slice) throw new Error("no slice");
    await open(coach.page, "/");
    await expect(coach.page.getByRole("heading", { level: 1, name: "Today" })).toBeVisible();
    await expect(coach.page.getByTestId("slice-links")).toHaveCount(0);
    await expect(coach.page.getByTestId("slice-links-phone")).toHaveCount(0);
    // The sidebar: Today, the slice's places, then its settings when the coach may open them.
    await expect(coach.page.getByTestId("places-nav").getByRole("link")).toHaveText([
      ...(menu.landing ? [menu.landing.label] : []),
      ...slice.places.map((p) => p.label),
      ...(slice.settingsRoute ? [`${slice.label} settings`] : []),
    ]);
    await expect(coach.page.getByTestId("places-nav-across").getByRole("link")).toHaveText(
      menu.across.map((p) => p.label),
    );
  } finally {
    await coach.context.close();
  }
});

test("a record opened at its row (a search hit's `focus`) is scrolled to and marked", async ({
  page,
}) => {
  const call = async <T>(name: string, input: unknown): Promise<T> => {
    const response = await page.request.post(`/api/v1/op/${name}`, {
      data: input,
      headers: { "idempotency-key": crypto.randomUUID() },
    });
    const body = (await response.json()) as { data?: T };
    expect(response.status(), `${name}: ${JSON.stringify(body).slice(0, 300)}`).toBe(200);
    return body.data as T;
  };
  const event = await call<{ id: string }>("record.create", {
    object: "ticketing.event",
    values: { name: unique("Focus night "), places: 20 },
  });
  const type = await call<{ id: string }>("record.create", {
    object: "ticketing.tickettype",
    values: { event: event.id, name: unique("Guest list "), price: 0, places: 10 },
  });
  const person = await call<{ id: string }>("person.create", {
    givenName: "Fern",
    familyName: unique("Focus"),
  });
  const ticket = await call<{ id: string }>("record.create", {
    object: "ticketing.ticket",
    values: { event: event.id, tickettype: type.id, holder: person.id },
  });
  // The person's tab listing their tickets, as the search hit's parent would name it.
  const views = await call<{
    pageTabs: {
      key: string;
      sections: { kind: string; view?: { spec?: { object?: string } } }[];
    }[];
  }>("view.recordViews", { object: "person" });
  const tab = views.pageTabs.find((t) =>
    t.sections.some((s) => s.kind === "view" && s.view?.spec?.object === "ticketing.ticket"),
  );
  if (!tab) throw new Error("no tab lists a person's tickets");

  await open(page, `/people/${person.id}?tab=${tab.key}&focus=${ticket.id}`);
  const row = page.locator(`[data-record-id="${ticket.id}"]`);
  await expect(row).toHaveAttribute("data-focused", "true");
  await expect(row).toBeInViewport();
  // The mark is brief.
  await expect(row).not.toHaveAttribute("data-focused", "true", { timeout: 5_000 });
});

test("on a phone the links are one row that scrolls sideways, each a 44px target", {
  tag: "@phone",
}, async ({ page }) => {
  test.skip(!isPhone(page), "the phone row");
  await open(page, "/");
  const menu = await myMenu(page);
  const row = page.getByTestId("slice-links-phone");
  // The admin of this host sees several slices (the first test says why).
  expect(menu.slices.length).toBeGreaterThan(1);
  await expect(row).toBeVisible();
  await expect(page.getByTestId("slice-links")).toBeHidden();
  const links = row.getByRole("link");
  await expect(links).toHaveCount(menu.slices.length + (menu.landing ? 1 : 0));
  for (const height of await links.evaluateAll((all) =>
    all.map((l) => l.getBoundingClientRect().height),
  )) {
    expect(height).toBeGreaterThanOrEqual(TARGET);
  }
  // One row: every link on the same line, wider than the screen, scrolling inside itself.
  const tops = await links.evaluateAll((all) =>
    all.map((l) => Math.round(l.getBoundingClientRect().top)),
  );
  expect(new Set(tops).size).toBe(1);
  // The row scrolls sideways inside itself: when the links are wider than the screen, it moves.
  const scrolls = await row.evaluate((el) => {
    const style = getComputedStyle(el);
    const before = el.scrollLeft;
    el.scrollLeft = el.scrollWidth;
    const moved = el.scrollLeft !== before;
    el.scrollLeft = before;
    return { overflow: style.overflowX, wider: el.scrollWidth > el.clientWidth, moved };
  });
  expect(["auto", "scroll"]).toContain(scrolls.overflow);
  expect(scrolls.moved).toBe(scrolls.wider);
  // The page itself never scrolls sideways.
  await expectNoHorizontalScroll(page);
  // The last slice, opened, is scrolled into view and marked.
  const last = menu.slices.at(-1);
  if (!last) throw new Error("no slice");
  await open(page, `/home/${last.key}`);
  const current = row.getByTestId(`slice-link-${last.key}`);
  await expect(current).toHaveAttribute("aria-current", "page");
  await expect(current).toBeInViewport();
  await expectNoHorizontalScroll(page);
});
