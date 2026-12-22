// Stage 74 step 3 end to end: live staff screens. Two staff browsers have the Front desk open on
// the same day; a walk-in booked from the second shows on the first within two seconds, with no
// reload. The desk's day is a live read (Bookings' `day`, `live: true`): its answer carries a
// ticket, the page's socket (`/api/v1/live`) holds it, and the booking's own commit sends the
// notice that tells it.
import { type APIRequestContext, expect, type Page, test } from "@playwright/test";
import { openScreen, unique } from "./helpers.ts";

async function op<T>(request: APIRequestContext, name: string, input: unknown): Promise<T> {
  const response = await request.post(`/api/v1/op/${name}`, {
    data: input,
    headers: { "idempotency-key": crypto.randomUUID() },
  });
  const body = (await response.json()) as { data?: T };
  expect(response.status(), `${name}: ${JSON.stringify(body).slice(0, 300)}`).toBe(200);
  return body.data as T;
}

const HOUR = 3_600_000;

/** A one-off class two hours from now, of a new class type. */
async function oneOff(page: Page) {
  await page.request.post("/api/v1/op/extension.install", {
    data: { id: "bookings", shipped: true },
    headers: { "idempotency-key": crypto.randomUUID() },
  });
  const name = unique("Strength ");
  const classType = await op<{ id: string }>(page.request, "record.create", {
    object: "bookings.classtype",
    values: { name },
  });
  const startsAt = new Date(Date.now() + 2 * HOUR).toISOString();
  const klass = await op<{ id: string }>(page.request, "record.create", {
    object: "bookings.class",
    values: {
      classType: classType.id,
      startsAt,
      endsAt: new Date(Date.now() + 3 * HOUR).toISOString(),
      timezone: "UTC",
      places: 6,
    },
  });
  return { id: klass.id, name, startsAt };
}

test("a booking made in another staff browser shows on the front desk within two seconds", async ({
  page,
  browser,
  baseURL,
}) => {
  test.setTimeout(120_000);
  const klass = await oneOff(page);
  const sockets: string[] = [];
  page.on("websocket", (socket) => sockets.push(new URL(socket.url()).pathname));
  await openScreen(page, "bookings", "Book someone in");
  const zone = await page.evaluate(() => Intl.DateTimeFormat().resolvedOptions().timeZone);
  const date = new Intl.DateTimeFormat("en-CA", { timeZone: zone }).format(
    new Date(klass.startsAt),
  );
  await page.getByLabel("Day", { exact: true }).fill(date);
  const desk = page.getByRole("region", { name: "Front desk" });
  const row = desk.getByRole("listitem").filter({ hasText: klass.name });
  await expect(row).toContainText("0 booked");
  await expect.poll(() => sockets).toContain("/api/v1/live");

  // The second browser: the same staff session in a context of its own.
  const other = await browser.newContext({ baseURL, storageState: "e2e/.auth/user.json" });
  try {
    const second = await other.newPage();
    await op(second.request, "x.bookings.bookFor", {
      classId: klass.id,
      newPerson: { givenName: unique("Walk"), familyName: "In" },
      confirmNew: true,
      paidAtDesk: true,
    });
    // No reload: the first browser's desk reads its day again on the socket's word.
    await expect(row).toContainText("1 booked", { timeout: 2_000 });
  } finally {
    await other.close();
  }
});
