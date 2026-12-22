// COS-59: on the generic record form and the record page, a date and time is entered and shown in
// the record's own time zone, never the device's. With the business in Sydney and this browser in
// Los Angeles, staff make an event in Bangkok, move it to Perth before saving (06:30 stays 06:30),
// then back to Bangkok on the saved record, and its page shows 6:30 am, Bangkok time. A zone that
// is the business's says nothing.
import { expect, type Locator, type Page, test } from "@playwright/test";
import { expectNoHorizontalScroll, open, unique } from "./helpers.ts";

test.use({ timezoneId: "America/Los_Angeles" });

async function staffOp<T>(page: Page, name: string, input: unknown): Promise<T> {
  const response = await page.request.post(`/api/v1/op/${name}`, {
    data: input,
    headers: { "idempotency-key": crypto.randomUUID() },
  });
  const body = (await response.json()) as { data?: T; error?: unknown };
  expect(response.status(), `${name}: ${JSON.stringify(body).slice(0, 300)}`).toBe(200);
  return body.data as T;
}

/** Opens the time zone picker in `scope`, searches it for `words` and picks `option`. */
async function pickZone(page: Page, scope: Locator, words: string, option: RegExp) {
  await scope.getByRole("combobox", { name: /^Time zone:/ }).click();
  await page.getByRole("combobox", { name: "Search time zone" }).fill(words);
  await page.getByRole("option", { name: option }).first().click();
}

test("an event's times are entered and shown in its own time zone", async ({ page }) => {
  await staffOp(page, "extension.install", { id: "ticketing", shipped: true });
  const before = await staffOp<{ timezone: string }>(page, "settings.get", {});
  if (before.timezone !== "Australia/Sydney") {
    await staffOp(page, "settings.update", { timezone: "Australia/Sydney" });
  }
  try {
    const name = unique("Muay Thai camp ");
    await open(page, "/x/ticketing.event");
    await page.getByRole("button", { name: "New event" }).first().click();
    const dialog = page.getByRole("dialog");
    await dialog.getByLabel(/^Name( \*)?$/).fill(name);
    await pickZone(page, dialog, "thailand", /Bangkok/);
    const starts = dialog.getByLabel(/^Starts( \(optional\))?$/);
    await starts.fill("2027-03-02T06:30");
    // The zone is said under the time: it is not the business's.
    await expect(dialog.getByTestId("new-startsAt-zone")).toHaveText("Bangkok time");

    // Moving it to Perth keeps the clock time.
    await pickZone(page, dialog, "perth", /Perth/);
    await expect(starts).toHaveValue("2027-03-02T06:30");
    await expect(dialog.getByTestId("new-startsAt-zone")).toHaveText("Perth time");
    await expectNoHorizontalScroll(page);
    await dialog.getByRole("button", { name: "Create event" }).click();
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(name);
    const id = page.url().split("/").at(-1)?.split("?")[0] ?? "";
    const made = await staffOp<{ values: Record<string, unknown> }>(page, "record.get", {
      object: "ticketing.event",
      id,
    });
    expect(made.values).toMatchObject({
      timezone: "Australia/Perth",
      startsAt: "2027-03-01T22:30:00.000Z",
    });

    // On the saved record: back to Bangkok, still 06:30.
    const card = page.getByTestId("record-fields");
    await card.getByRole("button", { name: /Edit/ }).click();
    await pickZone(page, card, "thailand", /Bangkok/);
    await expect(card.getByLabel(/^Starts$/)).toHaveValue("2027-03-02T06:30");
    await card.getByRole("button", { name: "Save" }).click();
    await expect(card.getByRole("button", { name: /Edit/ })).toBeVisible();
    await expect(card.locator('[data-field="startsAt"]')).toHaveText(
      "2 Mar 2027, 6:30 am (Bangkok time)",
    );
    const saved = await staffOp<{ values: Record<string, unknown> }>(page, "record.get", {
      object: "ticketing.event",
      id,
    });
    expect(saved.values.startsAt).toBe("2027-03-01T23:30:00.000Z");

    // In the business's zone nothing is said.
    await card.getByRole("button", { name: /Edit/ }).click();
    await pickZone(page, card, "sydney", /Sydney/);
    await expect(card.getByLabel(/^Starts$/)).toHaveValue("2027-03-02T06:30");
    await expect(card.getByTestId("f-startsAt-zone")).toHaveCount(0);
    await card.getByRole("button", { name: "Save" }).click();
    await expect(card.locator('[data-field="startsAt"]')).toHaveText("2 Mar 2027, 6:30 am");
  } finally {
    if (before.timezone !== "Australia/Sydney") {
      await staffOp(page, "settings.update", { timezone: before.timezone });
    }
  }
});
