// A value with a known set is picked, never typed (ADR 0023, amended 2026-12-01): staff put an
// event in another country by picking its time zone and its country by name, and its postcode is
// checked against that country's format before it is saved. What was picked is what the host
// keeps.
import { expect, type Locator, type Page, test } from "@playwright/test";
import { expectNoHorizontalScroll, open, unique } from "./helpers.ts";

async function staffOp<T>(page: Page, name: string, input: unknown): Promise<T> {
  const response = await page.request.post(`/api/v1/op/${name}`, {
    data: input,
    headers: { "idempotency-key": crypto.randomUUID() },
  });
  const body = (await response.json()) as { data?: T; error?: unknown };
  expect(response.status(), `${name}: ${JSON.stringify(body).slice(0, 300)}`).toBe(200);
  return body.data as T;
}

/** Opens the picker named `label`, searches it for `words` and picks the option `option`. */
async function pick(page: Page, scope: Locator, label: string, words: string, option: RegExp) {
  const name = new RegExp(`^${label.replace(/[()]/g, "\\$&")}:`);
  await scope.getByRole("combobox", { name }).click();
  await page.getByRole("combobox", { name: `Search ${label.toLowerCase()}` }).fill(words);
  await page.getByRole("option", { name: option }).click();
}

test("an event in another time zone and country, picked by name", async ({ page }) => {
  await staffOp(page, "extension.install", { id: "ticketing", shipped: true });
  const event = await staffOp<{ id: string }>(page, "record.create", {
    object: "ticketing.event",
    values: { name: unique("Camp ") },
  });

  await open(page, `/x/ticketing.event/${event.id}`);
  const card = page.getByTestId("record-fields");
  await card.getByRole("button", { name: /Edit/ }).click();

  // The zone is found by its country's name, with its offset beside it.
  await pick(page, card, "Time zone", "thailand", /Bangkok/);
  await expect(card.getByRole("combobox", { name: /^Time zone:/ })).toContainText("GMT+7");
  // The tax address is one address field (ADR 1690): its country, region and postcode.
  const address = card.getByRole("group", { name: /^Street address \(for tax\)/ });
  await pick(page, address, "Country", "thai", /Thailand/);
  // Thailand has no list of regions the host checks: its region is typed.
  await address.getByLabel("Region", { exact: true }).fill("Chiang Mai");
  // The postcode is checked as the host checks it, before saving.
  const postcode = address.getByLabel("Postcode", { exact: true });
  await postcode.fill("5020");
  await expect(card).toContainText("A postcode in Thailand is 5 digits, like 10110");
  await postcode.fill("50200");
  await expect(card).not.toContainText("A postcode in Thailand is 5 digits");
  await expectNoHorizontalScroll(page);
  await card.getByRole("button", { name: "Save" }).click();
  await expect(card.getByRole("button", { name: /Edit/ })).toBeVisible();
  await expect(card).toContainText("Asia/Bangkok");
  await expect(card).toContainText("Thailand");

  const saved = await staffOp<{ values: Record<string, unknown> }>(page, "record.get", {
    object: "ticketing.event",
    id: event.id,
  });
  expect(saved.values).toMatchObject({
    timezone: "Asia/Bangkok",
    taxCountry: "TH",
    taxRegion: "Chiang Mai",
    taxPostcode: "50200",
  });
});
