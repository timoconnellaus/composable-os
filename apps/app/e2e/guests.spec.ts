// Bringing a guest (stage 181, ADRs 2410 to 2413), one test per journey:
//   - an admin turns it on in Settings, and says how often, what it costs and what a plan gives;
//   - the desk books a member's guest in, the guest says they are coming on their own page, and the
//     desk checks them in once the member is there; the class list and the Person page say whose
//     guest they are.
// All text is fixture text. Nothing is emailed: a guest with a mobile alone has a link to pass on.
import { type APIRequestContext, expect, type Page, test } from "@playwright/test";
import { installShipped, open, unique } from "./helpers.ts";

async function op<T>(request: APIRequestContext, name: string, input: unknown) {
  const response = await request.post(`/api/v1/op/${name}`, {
    data: input,
    headers: { "idempotency-key": crypto.randomUUID() },
  });
  const body = (await response.json()) as { data?: T };
  expect(response.status(), `${name}: ${JSON.stringify(body).slice(0, 300)}`).toBe(200);
  return body.data as T;
}

const RULES = {
  on: true,
  atOnce: 1,
  same: { month: null, year: 3, ever: null },
  memberThere: true,
  price: "none",
  amount: null,
  passes: [],
  youngest: 16,
  visits: true,
  plans: [],
  things: [],
};

/** Somebody with a pass, so they may bring a guest. */
async function member(page: Page): Promise<{ id: string; name: string }> {
  const name = `Priya ${unique("Nair")}`;
  const { id } = await op<{ id: string }>(page.request, "person.create", { displayName: name });
  const type = await op<{ id: string }>(page.request, "record.create", {
    object: "memberships.passtype",
    values: { title: unique("Pass "), price: 6000, uses: 5, validDays: 90, status: "on_sale" },
  });
  // A pass gets in for bookings alone, until the business says it opens the door by itself.
  await op(page.request, "door.settings.update", {
    plans: [{ object: "memberships.passtype", id: type.id, getsIn: "open" }],
  });
  await op(page.request, "x.memberships.givePass", {
    personId: id,
    passTypeId: type.id,
    reason: "End-to-end test",
  });
  return { id, name };
}

test("an admin turns guests on and sets how often and what it costs", { tag: "@phone" }, async ({
  page,
}) => {
  await installShipped(page.request, "bookings");
  await op(page.request, "order.settings.update", { currency: "AUD" });
  await op(page.request, "guest.updateSettings", { ...RULES, on: false, price: "casual" });
  await open(page, "/settings/guests");
  await expect(page.getByText("Nothing, until you turn it on.")).toBeVisible();
  await page.getByRole("switch", { name: /can bring a guest/ }).click();
  await expect(page.getByText("The same person can come 3 times in 12 months.")).toBeVisible();
  await page
    .getByRole("combobox", { name: "How often the same person can come in a month" })
    .click();
  await page.getByRole("option", { name: "2 times", exact: true }).click();
  await expect(page.getByText("2 times a month and 3 times in 12 months")).toBeVisible();
  // An amount is saved with the choice, once there is one.
  await page.getByRole("combobox", { name: /What a guest costs/ }).click();
  await page.getByRole("option", { name: "a guest pays an amount you choose" }).click();
  const box = page.getByLabel("Each guest (AUD)");
  await box.fill("free");
  await box.blur();
  await expect(page.getByText("Write an amount, like 25")).toBeVisible();
  await box.fill("25");
  await box.blur();
  await expect
    .poll(async () => op(page.request, "guest.settings", {}))
    .toMatchObject({ on: true, price: "amount", amount: 2500, same: { month: 2, year: 3 } });
});

test("the desk books a guest in, who signs on their own page and comes in after the member", {
  tag: "@phone",
}, async ({ page, browser, baseURL }) => {
  await installShipped(page.request, "bookings");
  await installShipped(page.request, "memberships");
  await op(page.request, "guest.updateSettings", RULES);
  const priya = await member(page);
  const last = unique("Roberts");

  await open(page, "/s/core/door");
  await page.getByRole("button", { name: "Bring a guest" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("combobox", { name: "Who is bringing them?" }).fill(priya.name);
  await page.getByRole("option", { name: priya.name }).click();
  await dialog.getByLabel("First name").fill("Nia");
  await dialog.getByLabel("Last name").fill(last);
  await dialog.getByRole("button", { name: "Book them in" }).click();
  await expect(dialog.getByText("Add their mobile or their email")).toBeVisible();
  await dialog.getByLabel("Mobile").fill(`0491 57${String(Date.now()).slice(-5)}`);
  await dialog.getByRole("button", { name: "Book them in" }).click();
  await expect(dialog.getByText("Nia is booked in")).toBeVisible();
  const url = new URL(await dialog.getByLabel("Their link").inputValue());
  await dialog.getByRole("button", { name: "Done" }).click();
  const row = page
    .getByRole("list", { name: "Guests today" })
    .getByRole("listitem")
    .filter({ hasText: last });
  await expect(row).toContainText(`Guest of ${priya.name}`);
  await expect(row).toContainText("No photo. Check their ID.");

  // The guest, on their own phone, signed in to nothing.
  const context = await browser.newContext({
    baseURL,
    viewport: { width: 390, height: 844 },
    storageState: { cookies: [], origins: [] },
  });
  const phone = await context.newPage();
  await phone.goto(`${url.pathname}${url.search}`);
  await expect(phone.getByRole("heading", { name: /^Priya is bringing you to / })).toBeVisible();
  await expect(
    phone.getByText("Come in with Priya, after they check in. Leave when they do."),
  ).toBeVisible();
  await phone.getByLabel("Email").fill(`${unique("nia").toLowerCase()}@example.com`);
  const born = async (year: string) => {
    for (const [list, option] of [
      ["Day", "3"],
      ["Month", "February"],
      ["Year", year],
    ] as const) {
      await phone.getByRole("combobox", { name: list }).click();
      await phone.getByRole("option", { name: option, exact: true }).click();
    }
  };
  await born(String(new Date().getFullYear() - 13));
  await phone.getByRole("button", { name: /I'm coming|Next, read and sign/ }).click();
  await expect(phone.getByText("Guests are 16 and over.")).toBeVisible();
  await born("1990");
  await phone.getByRole("button", { name: "I'm coming" }).click();
  await expect(phone.getByRole("heading", { name: /^You're set for / })).toBeVisible();
  await phone.goto(`${url.pathname}?token=${"0".repeat(64)}`);
  await expect(phone.getByText("This link has ended.")).toBeVisible();
  await context.close();

  await page.reload();
  await expect(row).toContainText("Ready");
  // Stopped until the member has checked in, then in, with what staff do next.
  await row.getByRole("button", { name: /^Check Nia/ }).click();
  await expect(page.getByText(/Nia Roberts.*: .*who brings them/i)).toBeVisible();
  await page.getByRole("button", { name: "Someone else" }).click();
  const came = await op<{ result: string; reason: unknown }>(page.request, "visit.checkIn", {
    personId: priya.id,
  });
  expect(came).toMatchObject({ result: "checked_in", reason: null });
  await row.getByRole("button", { name: /^Check Nia/ }).click();
  await expect(page.getByText("is Priya's guest, and leaves when Priya does")).toBeVisible();
  await expect(row).toContainText("Came");

  await open(page, `/people/${priya.id}?tab=bookings`);
  await expect(page.getByRole("region", { name: "Guests" })).toContainText(`Brought Nia ${last}`);
});
