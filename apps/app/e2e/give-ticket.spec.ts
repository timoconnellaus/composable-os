// Making a record by hand (ADR 1050), one journey: staff give a complimentary ticket from Events.
// The dialog is Ticketing's declared form, "Give a ticket": its own line for the person, and only
// the event, a ticket type of that event and who it is for. No name (the host names the ticket
// after its holder), no state (it starts valid), nothing the check-in fills.
import { expect, type Page, test } from "@playwright/test";
import { choose, open, openPlace, unique } from "./helpers.ts";

async function op<T>(page: Page, name: string, input: unknown, ok = true): Promise<T> {
  const response = await page.request.post(`/api/v1/op/${name}`, {
    data: input,
    headers: { "idempotency-key": crypto.randomUUID() },
  });
  const body = (await response.json()) as { data?: T; error?: unknown };
  if (ok) expect(response.status(), `${name}: ${JSON.stringify(body).slice(0, 300)}`).toBe(200);
  return body.data as T;
}

test("staff give a complimentary ticket from Events", async ({ page }) => {
  await op(page, "extension.install", { id: "ticketing", shipped: true }, false);
  const name = unique("Comp night ");
  const event = await op<{ id: string }>(page, "record.create", {
    object: "ticketing.event",
    values: { name, places: 20 },
  });
  const other = await op<{ id: string }>(page, "record.create", {
    object: "ticketing.event",
    values: { name: unique("Other night "), places: 20 },
  });
  const type = unique("Guest list ");
  await op(page, "record.create", {
    object: "ticketing.tickettype",
    values: { event: event.id, name: type, price: 0, places: 10 },
  });
  const elsewhere = unique("Elsewhere ");
  await op(page, "record.create", {
    object: "ticketing.tickettype",
    values: { event: other.id, name: elsewhere, price: 10, places: 10 },
  });
  const family = unique("Guest");
  await op(page, "person.create", { givenName: "Grace", familyName: family });

  await open(page, "/");
  await openPlace(page, "events", "Tickets");
  await page.getByRole("button", { name: "Give a ticket" }).first().click();
  const dialog = page.getByRole("dialog", { name: "Give a ticket" });
  await expect(dialog.getByText(/A complimentary ticket/)).toBeVisible();
  // Only what a person knows when giving one.
  for (const absent of [/^Name/, /^State/, /^Checked in/]) {
    await expect(dialog.getByLabel(absent)).toHaveCount(0);
  }
  // The ticket types wait for the event, then list only that event's.
  await expect(dialog.getByLabel(/^Ticket type/)).toBeDisabled();
  await choose(dialog.getByLabel(/^Event/), name);
  await dialog.getByLabel(/^Ticket type/).click();
  await expect(page.getByRole("option", { name: elsewhere })).toHaveCount(0);
  await page.getByRole("option", { name: type }).click();
  await dialog.getByRole("button", { name: /^Holder:/ }).click();
  await page.getByRole("combobox", { name: "Search for holder" }).fill(family);
  await page.getByRole("option", { name: new RegExp(family) }).click();
  await dialog.getByRole("button", { name: "Give a ticket" }).click();

  // Named after its holder, and valid.
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(`Grace ${family}`);
  await expect(page.locator('[data-field="state"]')).toHaveText("Valid");
});
