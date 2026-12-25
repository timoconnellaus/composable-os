// Getting in (stage 169, ADRs 2290 to 2293), one test per journey:
//   - an owner sets one door code and who may be there when nobody is on; the code is read back only
//     when asked for;
//   - the desk checks in someone with no plan: stopped, let in with a reason, on the list of who's
//     in now and on their page, and taken off it again;
//   - an admin sets up a check-in tablet: it finds nobody it does not know, and lists nobody.
// All text is fixture text, and the code opens no door.
import { type APIRequestContext, expect, test } from "@playwright/test";
import { installShipped, open, unique } from "./helpers.ts";

const PORT = Number(process.env.E2E_PORT ?? 5179);
const DESK = `http://desk.localhost:${PORT}`;

async function op<T>(request: APIRequestContext, name: string, input: unknown) {
  const response = await request.post(`/api/v1/op/${name}`, {
    data: input,
    headers: { "idempotency-key": crypto.randomUUID() },
  });
  const body = (await response.json()) as { data?: T };
  expect(response.status(), `${name}: ${JSON.stringify(body).slice(0, 300)}`).toBe(200);
  return body.data as T;
}

test("an owner sets one door code, and who gets in when nobody is on", { tag: "@phone" }, async ({
  page,
}) => {
  await installShipped(page.request, "bookings");
  await op(page.request, "door.settings.update", { way: "staff", aloneAge: 18 });
  await open(page, "/settings/getting-in");
  await page.getByRole("radio", { name: "One door code" }).click();
  const box = page.getByLabel(/door code$/i);
  await box.fill("12");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByText("Use 3 to 12 characters")).toBeVisible();
  await box.fill("4417#");
  await page.getByRole("combobox", { name: "Only people who are get in" }).click();
  await page.getByRole("option", { name: "16 or older" }).click();
  await page.getByLabel("Who to call after hours").fill("0491 570 006");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByText("Saved. The new code shows in the app now.")).toBeVisible();
  await expect(page.getByTestId("save-bar")).toHaveCount(0);

  await expect(page.getByText("4417#")).toHaveCount(0);
  await page.getByRole("button", { name: "Show code" }).click();
  await expect(page.getByText("4417#")).toBeVisible();
  await page.getByRole("button", { name: "Hide code" }).click();
  await expect(page.getByText("4417#")).toHaveCount(0);
  expect(await op(page.request, "door.settings.get", {})).toMatchObject({
    way: "code",
    aloneAge: 16,
    helpPhone: "0491 570 006",
  });
});

test("the desk lets in someone the door would stop, with a reason", { tag: "@phone" }, async ({
  page,
}) => {
  await installShipped(page.request, "bookings");
  const name = `Priya ${unique("Nair")}`;
  const person = await op<{ id: string }>(page.request, "person.create", { displayName: name });
  await open(page, "/s/core/door");
  await page.getByRole("combobox", { name: "Find someone to check in" }).fill(name);
  await page.getByRole("option", { name }).click();
  await expect(page.getByText(`${name}: no plan or pass`)).toBeVisible();
  await page.getByRole("button", { name: "Let them in" }).click();
  await expect(page.getByText("Say why, then go ahead")).toBeVisible();
  await page.getByLabel("Why you're letting them in").fill("Trying the place out today");
  await page.getByRole("button", { name: "Let them in" }).click();
  await expect(page.getByText(`${name} is in`, { exact: true })).toBeVisible();
  const row = page
    .getByRole("list", { name: "Who's in now" })
    .getByRole("listitem")
    .filter({ hasText: name });
  await expect(row).toContainText("no plan or pass");
  await expect(row).toContainText("Trying the place out today");

  await open(page, `/people/${person.id}?tab=bookings`);
  await expect(page.getByText("can't come in now")).toBeVisible();
  await expect(page.getByText("Checked in by staff")).toBeVisible();

  await open(page, "/s/core/door");
  await page.getByRole("button", { name: `Undo ${name}'s check-in` }).click();
  await expect(page.getByText(`${name}'s check-in was undone`)).toBeVisible();
  await expect(row).toHaveCount(0);
});

test("an admin sets up a check-in tablet, which knows nobody it isn't told about", async ({
  page,
  browser,
}) => {
  const name = unique("Front door tablet ");
  await open(page, "/settings/devices");
  await page.getByRole("button", { name: "Enrol a device" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Name").fill(name);
  await dialog.getByRole("combobox", { name: "What is it for?" }).click();
  await page.getByRole("option", { name: "Check-in" }).click();
  await dialog.getByRole("button", { name: "Enrol" }).click();
  const code = (await dialog.getByTestId("enrol-code").textContent())?.trim() ?? "";
  await dialog.getByRole("button", { name: "Done" }).click();

  const context = await browser.newContext({
    baseURL: DESK,
    viewport: { width: 820, height: 1180 },
    hasTouch: true,
    storageState: { cookies: [], origins: [] },
  });
  const tablet = await context.newPage();
  await tablet.goto("/enrol");
  await tablet.getByLabel("Enrolment code").fill(code);
  await tablet.getByRole("button", { name: "Enrol" }).click();
  await expect(tablet.getByRole("heading", { name: "This device is enrolled" })).toBeVisible();
  await tablet.goto("/desk");
  await expect(tablet.getByRole("heading", { name: "Check in" })).toBeVisible();
  await tablet.getByRole("button", { name: "Use my name and PIN" }).click();
  await tablet.getByLabel("Full name").fill("Nobody Here");
  await tablet.getByLabel("PIN", { exact: true }).fill("4821");
  await tablet.getByRole("button", { name: "Check in" }).click();
  await expect(tablet.getByText("Not found. Try again, or see the desk.")).toBeVisible();
  await context.close();
});
