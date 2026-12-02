// Making a record by hand (ADR 1050), one journey: staff add a guest to an event, from the
// event's page (stage 86 Part A, `byHand.on`). A ticket is a log: it has no tab and no New button
// (U31), so its form, "Add a guest", is opened on its event, which it fills and never asks. The
// dialog asks only a ticket type of that event and who it is for: no name (the host names the
// ticket after its holder), no state (it starts valid), nothing the check-in fills.
import { expect, type Page, test } from "@playwright/test";
import { open, unique } from "./helpers.ts";

async function op<T>(page: Page, name: string, input: unknown, ok = true): Promise<T> {
  const response = await page.request.post(`/api/v1/op/${name}`, {
    data: input,
    headers: { "idempotency-key": crypto.randomUUID() },
  });
  const body = (await response.json()) as { data?: T; error?: unknown };
  if (ok) expect(response.status(), `${name}: ${JSON.stringify(body).slice(0, 300)}`).toBe(200);
  return body.data as T;
}

test("staff add a guest to an event from its page", async ({ page }) => {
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

  // Tickets have no list of their own to make one from: reached by its address, it says where
  // they are made, with no New button.
  await open(page, "/x/ticketing.ticket");
  await expect(page.getByTestId("log-note")).toContainText("Add a guest");
  await expect(page.getByRole("button", { name: "Add a guest" })).toHaveCount(0);

  await open(page, `/x/ticketing.event/${event.id}`);
  await page.getByRole("button", { name: "Add a guest" }).first().click();
  const dialog = page.getByRole("dialog", { name: "Add a guest" });
  await expect(dialog.getByText(/A complimentary ticket/)).toBeVisible();
  // Only what a person knows when giving one: never the event it is added on.
  for (const absent of [/^Name/, /^State/, /^Checked in/, /^Event/]) {
    await expect(dialog.getByLabel(absent)).toHaveCount(0);
  }
  // The ticket types are this event's only, from the start.
  await dialog.getByLabel(/^Ticket type/).click();
  await expect(page.getByRole("option", { name: elsewhere })).toHaveCount(0);
  await page.getByRole("option", { name: type }).click();
  await dialog.getByRole("button", { name: /^Holder:/ }).click();
  await page.getByRole("combobox", { name: "Search for holder" }).fill(family);
  await page.getByRole("option", { name: new RegExp(family) }).click();
  await dialog.getByRole("button", { name: "Add a guest" }).click();

  // Made on the event, and the page stays: named after its holder, and valid.
  await expect(dialog).toHaveCount(0);
  await expect(page).toHaveURL(new RegExp(`/x/ticketing.event/${event.id}`));
  const tickets = await op<{ items: { title: string | null; values: Record<string, unknown> }[] }>(
    page,
    "record.list",
    { object: "ticketing.ticket", filter: { field: "event", op: "eq", value: event.id } },
  );
  expect(tickets.items.map((t) => [t.title, t.values.state])).toEqual([
    [`Grace ${family}`, "valid"],
  ]);
});
