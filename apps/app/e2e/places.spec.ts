// The menu is places (stage 79 step 6, ADR 1000), grouped into slices (stage 86 Part B): each
// place once, reached from its slice's link across the top and the sidebar (slices.spec.ts holds
// the frame itself), a place of several tabs shows them as a strip over the routes that exist,
// and the machinery is in no entry. This server runs hosts/crm, so its
// preset is `crm`; the gym's menu (an owner's 14 places, a coach's 6) is proven at the host
// (packages/core/test/places.test.ts) and seen on staging once COS_PRESET=gym is set there.
import { expect, type Page, test } from "@playwright/test";
import { isPhone, open, openPlace, placeTabs, pressUntil } from "./helpers.ts";

interface Places {
  preset: string | null;
  places: { key: string; label: string; tabs: { label: string; parts: { route: string }[] }[] }[];
}

async function myPlaces(page: Page): Promise<Places> {
  const response = await page.request.post("/api/v1/op/places.mine", {
    data: {},
    headers: { "idempotency-key": crypto.randomUUID() },
  });
  expect(response.status()).toBe(200);
  return ((await response.json()) as { data: Places }).data;
}

test("an admin's menu is the product's places, each once, with a place's tabs over its pages", {
  tag: "@phone",
}, async ({ page }) => {
  await open(page, "/");
  const mine = await myPlaces(page);
  expect(mine.preset).toBe("crm");
  // The CRM's own first: Today, then its one slice's places (stage 86 Part J), then those across.
  expect(mine.places.slice(0, 5).map((p) => p.label)).toEqual([
    "Today",
    "Inbox",
    "Organisations",
    "Leads",
    "Deals",
  ]);
  // No place twice (U2).
  const labels = mine.places.map((p) => p.key);
  expect(new Set(labels).size).toBe(labels.length);
  // No machinery in the sidebar (U14): each is reached by its address and by search.
  if (isPhone(page)) await page.getByRole("button", { name: "Toggle navigation" }).click();
  const nav = page.getByLabel("Main navigation");
  for (const name of ["Extensions", "System status", "Assistant", "Trash", "Automations"]) {
    await expect(nav.getByRole("link", { name, exact: true })).toHaveCount(0);
  }
  // On a phone, every entry is a 44px target (U10).
  if (isPhone(page)) {
    for (const box of await nav
      .getByRole("link")
      .evaluateAll((links) => links.map((l) => l.getBoundingClientRect().height))) {
      expect(box).toBeGreaterThanOrEqual(44);
    }
    await page.keyboard.press("Escape");
  }

  // People's tabs, over the routes that exist: To review opens Suggested contacts.
  // The CRM's three first; then what installed packs suggest for `people` (memberships' lists).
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
  await openPlace(page, "today");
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
  // Every place of the menu (U16), with the slice it is in beside it (stage 86 Part E).
  const literal = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  for (const place of mine.places) {
    await search(place.label);
    await expect(
      palette
        .getByRole("option", { name: new RegExp(`^Go to ${literal(place.label)}\\b`) })
        .first(),
    ).toBeVisible();
  }
  // A tab by the names its parts had: "duplicates" finds To review, held in People.
  await search("duplicates");
  await expect(palette.getByRole("option", { name: /^To review/ })).toBeVisible();
  // A set-up list in Settings → Your business, by its own name: the CRM's pipelines.
  await search("pipelines");
  await expect(palette.getByRole("option", { name: /Pipelines/ })).toBeVisible();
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
