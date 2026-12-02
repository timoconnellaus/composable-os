// The frame (stage 86 Part C, ADR 1080 decision 3): an admin lands on Today, with Today and the
// links to their slices across the top; the open one is marked, a slice where something waits has
// a dot named with its count, and Today's sidebar is the places across the business. A slice's
// link opens its home; its sidebar is Home, its places and "<Slice> settings", which opens one
// section at a time. On a phone the links are one row that scrolls sideways, each 44px tall.
//
// This server runs hosts/crm, whose one slice (Sales) shows no links across the top; the packs the
// global setup installs add slices of their own after it (Part B: an addition adds a slice), so
// what the links show is checked against the host's answer (`places.mine`). That a coach of the
// gym and the CRM alone see one slice is proven at the host (packages/core/test/places.test.ts).
import { expect, type Page, test } from "@playwright/test";
import { expectNoHorizontalScroll, isPhone, type MyMenu, myMenu, open } from "./helpers.ts";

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

  if (menu.slices.length < 2) {
    // One slice: no links across the top; the sidebar is Today, the slice's places, its settings.
    await expect(bar).toHaveCount(0);
    const slice = menu.slices[0];
    await expect(page.getByTestId("places-nav").getByRole("link")).toHaveText([
      ...(menu.landing ? [menu.landing.label] : []),
      ...(slice?.places.map((p) => p.label) ?? []),
      ...(slice?.settingsRoute ? [`${slice.label} settings`] : []),
    ]);
    return;
  }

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

test("on a phone the links are one row that scrolls sideways, each a 44px target", {
  tag: "@phone",
}, async ({ page }) => {
  test.skip(!isPhone(page), "the phone row");
  await open(page, "/");
  const menu = await myMenu(page);
  const row = page.getByTestId("slice-links-phone");
  if (menu.slices.length < 2) {
    await expect(row).toHaveCount(0);
    return;
  }
  await expect(row).toBeVisible();
  await expect(page.getByTestId("slice-links")).toBeHidden();
  const links = row.getByRole("link");
  await expect(links).toHaveCount(menu.slices.length + (menu.landing ? 1 : 0));
  for (const height of await links.evaluateAll((all) =>
    all.map((l) => l.getBoundingClientRect().height),
  )) {
    expect(height).toBeGreaterThanOrEqual(TARGET);
  }
  // It scrolls inside itself; the page never scrolls sideways.
  await expectNoHorizontalScroll(page);
  // The last slice, opened, is scrolled into view and marked.
  const last = menu.slices.at(-1);
  if (!last) return;
  await open(page, `/home/${last.key}`);
  const current = row.getByTestId(`slice-link-${last.key}`);
  await expect(current).toHaveAttribute("aria-current", "page");
  await expect(current).toBeInViewport();
  await expectNoHorizontalScroll(page);
});
