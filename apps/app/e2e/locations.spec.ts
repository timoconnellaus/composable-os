// More than one location (stage 168, ADRs 2280 to 2284), one journey: an owner with one location
// sees no word of it on a class or a plan, adds a second one copied from the first, answers which
// plans work there, gives a plan its own price there, then says a class is cancelled late sooner
// there. A visitor is offered both. It closes the second location after itself: the specs share a
// database, and a business has one location in all the others. All text is fixture text.
import { type APIRequestContext, expect, type Page, test } from "@playwright/test";
import { installShipped, open, unique } from "./helpers.ts";
import { monthlyPlan } from "./membership-plans.ts";

async function op<T>(request: APIRequestContext, name: string, input: unknown) {
  const response = await request.post(`/api/v1/op/${name}`, {
    data: input,
    headers: { "idempotency-key": crypto.randomUUID() },
  });
  const body = (await response.json()) as { data?: T };
  expect(response.status(), `${name}: ${JSON.stringify(body).slice(0, 300)}`).toBe(200);
  return body.data as T;
}

const LATE = "Free to cancel until";

interface Shown {
  items: { id: string; name: string }[];
}

/** Every plan answered: `no` for one, yes for the rest (the database is shared). */
async function answerPlans(page: Page, no: string) {
  // The page's own, not the menu's Add.
  const add = page.locator("#main").getByRole("button", { name: "Add", exact: true });
  await expect(add).toBeDisabled();
  for (const group of await page.getByRole("radiogroup").all()) {
    const name = await group.getAttribute("aria-label");
    await group.getByRole("radio", { name: name === no ? "No" : "Yes" }).click();
  }
  await add.click();
}

test("an owner opens a second location like the first, and changes only what differs", {
  tag: "@phone",
}, async ({ page, browser, baseURL }) => {
  test.setTimeout(180_000);
  await installShipped(page.request, "bookings");
  await installShipped(page.request, "memberships");
  const room = unique("Studio ");
  await op(page.request, "record.create", { object: "bookings.room", values: { name: room } });
  const everywhere = unique("All classes ");
  const here = unique("Off-peak ");
  for (const title of [everywhere, here]) {
    await monthlyPlan(page.request, { title, price: 64, status: "on_sale" });
  }

  // With one location nothing says so.
  await open(page, "/settings/business/bookings");
  await expect(
    page.getByRole("combobox", { name: LATE, exact: true }).filter({ visible: true }),
  ).toBeVisible();
  await expect(page.getByText("Same at every location")).toHaveCount(0);

  const name = unique("Harbour Road ");
  await open(page, "/settings/locations");
  await page.getByRole("link", { name: "Add a location" }).click();
  await page.getByLabel("Name", { exact: true }).fill(name);
  await page.getByLabel("Address").fill("88 Harbour Road, Newcastle NSW 2300");
  await page.getByRole("button", { name: "Next" }).click();
  await answerPlans(page, here);
  let added: string | undefined;
  try {
    await expect(page.getByText("What’s different there?")).toBeVisible();
    added = new URL(page.url()).pathname.split("/").pop();
    const location = added as string;

    // Its rooms are its own; which plans work there is what was answered.
    const rooms = await op<{ items: { values: Record<string, unknown> }[] }>(
      page.request,
      "record.list",
      { object: "bookings.room", filter: { field: "location", op: "eq", value: location } },
    );
    expect(rooms.items.map((r) => r.values.name)).toContain(room);

    await page.getByRole("link", { name: /^Prices/ }).click();
    await page.getByLabel(new RegExp(`^${everywhere}.* at ${name}`)).fill("54");
    await page.getByRole("button", { name: "Save", exact: true }).click();
    await expect(page.getByText("Prices saved")).toBeVisible();

    // The same line under the setting itself, and only for the location that differs.
    await open(page, "/settings/business/bookings");
    const cancelling = page.getByRole("group", { name: "Cancelling" });
    await cancelling.getByRole("button", { name: "Different at a location" }).click();
    await page.getByRole("menuitem", { name }).click();
    await cancelling
      .getByRole("combobox", { name: `${LATE} at ${name}` })
      .filter({ visible: true })
      .click();
    await page.getByRole("option", { name: "12 hours" }).click();
    await expect
      .poll(async () => {
        const { items } = await op<{
          items: { field: string; location: string; value: unknown }[];
        }>(page.request, "location.values.list", { of: { extension: "bookings" } });
        return items.filter((v) => v.location === location && v.field === "lateMinutes");
      })
      .toEqual([expect.objectContaining({ value: 720 })]);

    // Its door is its own (stage 169): set at one, the other keeps what it had.
    await open(page, "/settings/getting-in");
    await page.getByRole("combobox", { name: "Location" }).click();
    await page.getByRole("option", { name }).click();
    await expect(page).toHaveURL(new RegExp(location));
    await page.getByLabel("Who to call after hours").fill("0491 570 158");
    await page.getByRole("button", { name: "Save", exact: true }).click();
    await expect(page.getByText("Saved", { exact: true })).toBeVisible();
    const phone = async (at: { location?: string }) =>
      (await op<{ helpPhone: string | null }>(page.request, "door.settings.get", at)).helpPhone;
    expect(await phone({ location })).toBe("0491 570 158");
    expect(await phone({})).not.toBe("0491 570 158");

    const visitor = await browser.newContext({
      baseURL: baseURL ?? "",
      storageState: undefined,
    });
    const shown = await op<Shown>(visitor.request, "location.shown", {});
    expect(shown.items.map((l) => l.name)).toContain(name);
    expect(shown.items).toHaveLength(2);
    await visitor.close();
  } finally {
    const { items } = await op<{ items: { id: string; name: string; state: string }[] }>(
      page.request,
      "location.list",
      {},
    );
    const made = items.find((l) => l.name === name && l.state === "open");
    if (made) await op(page.request, "location.close", { id: made.id });
  }
  await open(page, "/settings/business/bookings");
  await expect(
    page.getByRole("combobox", { name: LATE, exact: true }).filter({ visible: true }),
  ).toBeVisible();
  await expect(page.getByText("Same at every location")).toHaveCount(0);
});
