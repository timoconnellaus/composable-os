// A form backed by a tool (ADR 1052), one journey: staff book a personal-training session from
// the appointments list. "Book an appointment" asks the client, the service, the start, the coach
// and the room, whether they paid at the desk and a note; it calls Bookings' bookAppointment, so
// the coach must be free and what the client holds is spent, as the desk's booking does.
import { expect, type Page, test } from "@playwright/test";
import { choose, open, staffAccount, unique } from "./helpers.ts";

async function op<T>(page: Page, name: string, input: unknown, ok = true): Promise<T> {
  const response = await page.request.post(`/api/v1/op/${name}`, {
    data: input,
    headers: { "idempotency-key": crypto.randomUUID() },
  });
  const body = (await response.json()) as { data?: T; error?: unknown };
  if (ok) expect(response.status(), `${name}: ${JSON.stringify(body).slice(0, 300)}`).toBe(200);
  return body.data as T;
}

/** Tomorrow at 10:00 in this browser's zone, as a datetime-local value. */
function tomorrowAtTen(): string {
  const day = new Date(Date.now() + 86_400_000);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${day.getFullYear()}-${pad(day.getMonth() + 1)}-${pad(day.getDate())}T10:00`;
}

test("staff book a personal-training session, paid at the desk", async ({
  page,
  browser,
  baseURL,
}) => {
  test.setTimeout(120_000);
  await op(page, "extension.install", { id: "bookings", shipped: true }, false);
  const service = unique("PT hour ");
  await op(page, "record.create", {
    object: "bookings.service",
    values: { title: service, length: 60, price: 90 },
  });
  const trainer = await staffAccount(browser, page, baseURL ?? "", unique("Coach "));
  const coach = unique("Coach ");
  await op(page, "record.create", {
    object: "bookings.staffmember",
    values: { name: coach, user: trainer.id },
  });
  const family = unique("Client");
  await op(page, "person.create", { givenName: "Ada", familyName: family });

  await open(page, "/x/bookings.appointment");
  await page.getByRole("button", { name: "Book an appointment" }).first().click();
  const dialog = page.getByRole("dialog", { name: "Book an appointment" });
  await expect(dialog.getByText(/uses a session of a pass or membership/)).toBeVisible();
  // Nothing the booking itself works out: its end, its state, who booked it.
  for (const absent of [/^Ends/, /^State/, /^Booked by/]) {
    await expect(dialog.getByLabel(absent)).toHaveCount(0);
  }
  await dialog.getByRole("button", { name: /^Client:/ }).click();
  await page.getByRole("combobox", { name: "Search for client" }).fill(family);
  await page.getByRole("option", { name: new RegExp(family) }).click();
  await choose(dialog.getByLabel(/^Service/), service);
  await dialog.getByLabel(/^Starts/).fill(tomorrowAtTen());
  await choose(dialog.getByLabel(/^Staff member/), coach);
  await dialog.getByLabel(/^Paid at the desk/).check();
  await dialog.getByRole("button", { name: "Book an appointment" }).click();

  // Booked by the tool: named after its service, an hour long, paid at the desk.
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(service);
  await expect(page.locator('[data-field="state"]')).toHaveText("Booked");
  await expect(page.locator('[data-field="paidOtherwise"]')).toContainText(/Yes|✓/);
  await trainer.context.close();
});
