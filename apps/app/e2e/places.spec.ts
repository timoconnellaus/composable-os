// The menu is places (stage 79 step 6, ADR 1000) in slices (stage 86, ADR 1080): the frame renders
// the caller's slices from `places.mine` as links across the top and the open slice's places as
// the sidebar, each place once, a place of several tabs shows them as a strip over the
// routes that exist, and the machinery is in no entry. This server runs hosts/fixture, so its
// product is the fixture (stage 92 Part D); its whole menu, and a coach's, is proven at the host
// (packages/core/test/places.test.ts).
import { expect, type Page, test } from "@playwright/test";
import { isPhone, open, openPlace, placeTabs, pressUntil, sliceLink } from "./helpers.ts";

interface Places {
  preset: string | null;
  places: { key: string; label: string; tabs: { label: string; parts: { route: string }[] }[] }[];
  landing: string | null;
  slices: { key: string; label: string; places: string[] }[];
  across: string[];
}

async function myPlaces(page: Page): Promise<Places> {
  const response = await page.request.post("/api/v1/op/places.mine", {
    data: {},
    headers: { "idempotency-key": crypto.randomUUID() },
  });
  expect(response.status()).toBe(200);
  return ((await response.json()) as { data: Places }).data;
}

test("an admin's menu is the product's slices across the top and the open slice's places beside the page", {
  tag: "@phone",
}, async ({ page }) => {
  await open(page, "/");
  const mine = await myPlaces(page);
  expect(mine.preset).toBe("fixture");
  // The fixture's slices (stage 86, ADR 1080), then a slice for each place the installed packs
  // suggest that the product does not hold.
  expect(mine.landing).toBe("today");
  // Its slices in its order, each with a place the caller has (a pack not installed here, as
  // Jobs may not be, leaves its slice out).
  const fixture = ["sales", "jobs", "bookings", "members"];
  const theirs = mine.slices.map((s) => s.key).filter((key) => fixture.includes(key));
  expect(theirs).toEqual(fixture.filter((key) => theirs.includes(key)));
  expect(theirs).toEqual(expect.arrayContaining(["sales", "bookings", "members"]));
  expect(mine.across).toEqual([
    "inbox",
    "people",
    "organisations",
    "payments",
    "reports",
    "settings",
  ]);
  // Every place once: the landing place, in one slice, or across (U2).
  const placed = [mine.landing, ...mine.slices.flatMap((s) => s.places), ...mine.across];
  expect([...placed].sort()).toEqual(mine.places.map((p) => p.key).sort());

  // Across the top: Today, then each slice (on a phone, the row under the bar); Today is open.
  await expect(sliceLink(page, "today")).toHaveAttribute("aria-current", "page");
  if (isPhone(page)) {
    const row = page.getByTestId("slice-links-phone").locator('a[data-testid^="slice-link-"]');
    await expect(row).toHaveCount(mine.slices.length + 1);
    // Each link is a 44px target (U10).
    for (const height of await row.evaluateAll((links) =>
      links.map((l) => l.getBoundingClientRect().height),
    )) {
      expect(height).toBeGreaterThanOrEqual(44);
    }
  }

  const label = (key: string) => mine.places.find((p) => p.key === key)?.label ?? key;
  const entries = (list: string) =>
    page.getByTestId(list).locator('[data-testid^="place-nav-"]').getByRole("link");
  // On Today the sidebar is the places across the business only.
  if (isPhone(page)) await page.getByRole("button", { name: "Toggle navigation" }).click();
  const nav = page.getByLabel("Main navigation");
  await expect(entries("places-nav-across")).toHaveText(mine.across.map(label));
  await expect(entries("places-nav")).toHaveCount(0);
  // No machinery in any entry (U14): each is reached by its address and by search.
  for (const name of ["Extensions", "System status", "Assistant", "Trash", "Automations"]) {
    await expect(nav.getByRole("link", { name, exact: true })).toHaveCount(0);
  }
  // On a phone, every entry is a 44px target (U10).
  if (isPhone(page)) {
    for (const height of await entries("places-nav-across").evaluateAll((links) =>
      links.map((l) => l.getBoundingClientRect().height),
    )) {
      expect(height).toBeGreaterThanOrEqual(44);
    }
    await page.keyboard.press("Escape");
  }

  // A slice's link opens its first place, and the sidebar is its places, its settings, then
  // the places across.
  const bookings = mine.slices.find((s) => s.key === "bookings");
  if (!bookings) throw new Error("no Bookings slice");
  // At a laptop's width a slice that does not fit is under More (Jobs, when a spec before this one
  // installed it, takes Bookings' room).
  if ((await sliceLink(page, "bookings").count()) === 0) {
    await page.getByTestId("slice-links-more").click();
  }
  await sliceLink(page, "bookings").click();
  await expect(sliceLink(page, "bookings")).toHaveAttribute("aria-current", "page");
  if (isPhone(page)) await page.getByRole("button", { name: "Toggle navigation" }).click();
  await expect(entries("places-nav")).toHaveText(bookings.places.map(label));
  await expect(entries("places-nav").first()).toHaveAttribute("aria-current", "page");
  await expect(page.getByTestId("slice-settings-bookings")).toHaveText("Booking settings");
  if (isPhone(page)) await page.keyboard.press("Escape");

  // People's tabs, over the routes that exist: To review opens Suggested contacts.
  // The fixture's three first; then what installed packs suggest for `people`.
  const people = mine.places.find((p) => p.key === "people")?.tabs.map((t) => t.label) ?? [];
  expect(people.slice(0, 3)).toEqual(["People", "To review", "Recent activity"]);
  await openPlace(page, "people");
  await expect(page).toHaveURL(/\/people$/);
  await expect(placeTabs(page)).toHaveText(people);
  await openPlace(page, "people", "To review");
  await expect(page).toHaveURL(/\/suggested-contacts$/);
  // The place is current in the menu (on a phone the drawer has closed behind the link).
  if (!isPhone(page)) {
    await expect(page.getByTestId("place-nav-people").getByRole("link")).toHaveAttribute(
      "aria-current",
      "page",
    );
  }
  // A place of one tab has no strip; Today is the first screen.
  await openPlace(page, "organisations");
  await expect(page).toHaveURL(/\/organisations$/);
  await expect(page.getByTestId("place-tabs")).toHaveCount(0);
  await sliceLink(page, "today").click();
  await expect(page).toHaveURL(/\/$/);
  await expect(page.getByRole("heading", { level: 1, name: "Today" })).toBeVisible();
});

test("search finds every place, tab and settings page, each by the name it had before", async ({
  page,
}) => {
  await open(page, "/");
  const palette = page.getByRole("dialog", { name: "Command palette" });
  const search = async (words: string) => {
    if (!(await palette.isVisible())) await pressUntil(page, "ControlOrMeta+k", palette);
    const input = palette.getByRole("combobox");
    await input.fill(words);
  };
  const mine = await myPlaces(page);
  // Every place of the menu (U16).
  for (const place of mine.places) {
    await search(place.label);
    await expect(
      palette.getByRole("option", { name: `Go to ${place.label}`, exact: true }),
    ).toBeVisible();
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
