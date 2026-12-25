// Opening hours (stage 145, ADRs 2050 and 2053), one journey on Settings → Opening hours: an owner
// opens 24 hours with someone on twice a day, makes a room open only when staffed, then adds a
// special day that says how many classes it cancels before it does. A visitor reads the hours
// without signing in, and the timetable shows the day as closed. All text is fixture text.
import { type APIRequestContext, expect, test } from "@playwright/test";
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

const addDays = (date: string, days: number) =>
  new Date(Date.parse(`${date}T00:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);

test(
  "an owner sets the hours, a room and a day with nobody on, and a visitor reads them",
  {
    tag: "@phone",
  },
  async ({ page, browser, baseURL }, info) => {
    test.setTimeout(180_000);
    await installShipped(page.request, "bookings");
    const phone = info.project.name === "phone";
    const before = await op<{ today: string }>(page.request, "openingHours.get", {});
    await op(page.request, "openingHours.set", { open: null, staffed: null });
    const room = unique("Boxing area ");
    await op(page.request, "record.create", {
      object: "bookings.room",
      values: { name: room },
    });
    // A day of its own for each run and width: they share a database.
    const date = addDays(before.today, 30 + (Date.now() % 150) + (phone ? 150 : 0));
    const title = unique("Early class ");
    const kind = await op<{ id: string }>(page.request, "record.create", {
      object: "bookings.classtype",
      values: { name: unique("Strength ") },
    });
    const addClass = (hour: number) =>
      op(page.request, "record.create", {
        object: "bookings.class",
        values: {
          title,
          classType: kind.id,
          startsAt: `${date}T0${hour}:00:00.000Z`,
          endsAt: `${date}T0${hour + 1}:00:00.000Z`,
          places: 8,
          state: "scheduled",
        },
      });
    await addClass(2);

    await open(page, "/settings/opening-hours");
    await page.getByRole("button", { name: "Add opening hours" }).click();
    await page.getByRole("radio", { name: "24 hours, every day" }).click();
    await page.getByRole("button", { name: "Add a time" }).click();
    await page.getByLabel("Staffed, from").fill("06:00");
    await page.getByLabel("Staffed, to").fill("12:00");
    await page.getByRole("button", { name: "Add a time" }).click();
    await page.getByLabel("Staffed, from 2").fill("15:30");
    await page.getByLabel("Staffed, to 2").fill("19:30");
    await page.getByRole("combobox", { name: room }).click();
    await page.getByRole("option", { name: "Only when staffed" }).click();
    await page.getByRole("button", { name: "Save", exact: true }).click();
    await expect(page.getByText("Opening hours saved")).toBeVisible();
    await expect(page.getByTestId("save-bar")).toHaveCount(0);

    // The day: what is on it first, then what happens to it, then Save.
    await page.getByRole("link", { name: "Add a special day" }).click();
    await page.getByLabel("Day", { exact: true }).fill(date);
    await page.getByLabel("Name").fill("Coach training");
    await page.getByRole("combobox", { name: "Someone is on" }).click();
    await page.getByRole("option", { name: "Nobody on" }).click();
    await expect(page.getByText("1 that day")).toBeVisible();
    await page.getByRole("combobox", { name: "Classes" }).click();
    await page.getByRole("option", { name: "Cancel it" }).click();
    await expect(page.getByText("Nobody is booked yet.")).toBeVisible();
    // A class added meanwhile: nothing is cancelled until the page has shown the new number.
    await addClass(4);
    await page.getByRole("button", { name: "Save", exact: true }).click();
    await expect(page.getByText("Bookings changed while this was open.")).toBeVisible();
    await expect(page.getByText("2 that day")).toBeVisible();
    await page.getByRole("button", { name: "Save", exact: true }).click();
    await expect(page.getByText("Coach training saved. 2 classes cancelled.")).toBeVisible();

    // The website asks with no sign-in, and is told the hours and the day, never a class's name.
    const visitor = await browser.newContext({ baseURL: baseURL ?? "", storageState: undefined });
    const now = await op<{
      open: { now: boolean; always: boolean };
      things: { name: string; as: string }[];
    }>(visitor.request, "openingHours.now", {});
    expect(now.open).toMatchObject({ now: true, always: true });
    expect(now.things).toContainEqual(expect.objectContaining({ name: room, as: "staffed" }));
    expect(JSON.stringify(now)).not.toContain(title);
    await visitor.close();

    const day = await op<{ closed: { reason: string } | null; classes: { status: string }[] }>(
      page.request,
      "x.bookings.day",
      { date, timeZone: "UTC" },
    );
    expect(day.closed?.reason).toBe("Coach training");
  },
);
