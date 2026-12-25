// On hold (stage 146) end to end, one test per journey: staff put a member on hold from their page
// having seen what it does, a class they had is cancelled, the front desk is warned and books them
// anyway with a reason, the class list says "On hold" and never why, and ending it puts them back.
// Who may book is the host's (packages/core/test/person-hold.test.ts and
// apps/runner/test/bookings-hold.test.ts); this is the staff's screens over it.
import { type APIRequestContext, expect, test } from "@playwright/test";
import { choose, open, openScreen, unique } from "./helpers.ts";
import { byName } from "./names.ts";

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

test("staff put a member on hold, book them anyway, and end it", async ({ page }) => {
  const person = await op<{ id: string }>(page.request, "person.create", {
    givenName: unique("Priya"),
    familyName: "Nair",
  });
  const { givenName: name } = await op<{ givenName: string }>(page.request, "person.get", {
    id: person.id,
  });
  const zone = await page.evaluate(() => Intl.DateTimeFormat().resolvedOptions().timeZone);
  const startsAt = Date.now() + HOUR;
  const aClass = async () => {
    const title = unique("Mobility ");
    const type = await op<{ id: string }>(page.request, "record.create", {
      object: "bookings.classtype",
      values: { name: title },
    });
    const klass = await op<{ id: string }>(page.request, "record.create", {
      object: "bookings.class",
      values: {
        classType: type.id,
        startsAt: new Date(startsAt).toISOString(),
        endsAt: new Date(startsAt + HOUR).toISOString(),
        timezone: "UTC",
        places: 6,
      },
    });
    return { id: klass.id, title };
  };
  const booked = await aClass();
  const other = await aClass();
  await op(page.request, "x.bookings.bookFor", {
    classId: booked.id,
    personId: person.id,
    paidAtDesk: true,
  });

  // Their page, Bookings: put them on hold. What it does is there before it starts.
  await open(page, `/people/${person.id}?tab=bookings`);
  await page.getByRole("link", { name: "Put on hold" }).click();
  await expect(page.getByRole("heading", { name: `Put ${name} on hold` })).toBeVisible();
  const does = byName(page, "part:hold-does");
  await expect(does).toContainText("1 booking is");
  await expect(does).toContainText(booked.title);
  await page.getByRole("button", { name: "Private note" }).click();
  await page.getByLabel(/^Private note, for staff/).fill("Spoke on the phone");
  // Enter in the box itself starts it, with what is typed there.
  await page.getByLabel(`Why, as ${name} reads it`).fill("See the front desk first.");
  await page.getByLabel(`Why, as ${name} reads it`).press("Enter");

  const holds = byName(page, "part:person-holds");
  await expect(holds).toContainText("On hold until you end it");
  await expect(holds).toContainText("See the front desk first.");
  await expect(byName(holds, "part:hold-note")).toContainText("Spoke on the phone");

  // The front desk: warned, and booked anyway with a reason.
  await openScreen(page, "bookings", "Book someone in");
  // The day the class is on, where this browser is.
  await page
    .getByLabel("Day", { exact: true })
    .fill(new Intl.DateTimeFormat("en-CA", { timeZone: zone }).format(startsAt));
  const desk = page.getByRole("region", { name: "Front desk" });
  const form = desk.getByRole("form", { name: "Book someone in" });
  await choose(form.getByRole("combobox", { name: "Class" }), new RegExp(other.title));
  await form.getByLabel("Find someone on file").fill(name);
  await form.getByRole("radio", { name: new RegExp(name) }).click();
  await form.getByRole("button", { name: "Book them in" }).click();
  await expect(desk.getByRole("alert")).toContainText("Bookings are on hold");
  await expect(desk.getByRole("alert")).not.toContainText("See the front desk first.");
  await desk.getByRole("button", { name: "Book anyway" }).click();
  await expect(desk.getByText("Say why, then go ahead")).toBeVisible();
  await desk.getByLabel("Why you're letting them in").fill("Agreed with the manager");
  await desk.getByRole("button", { name: "Book anyway" }).click();
  await expect(form.getByRole("status")).toHaveText("Booked in.");

  // The class's list says they are on hold, and never why.
  await open(page, `/x/bookings.class/${other.id}?tab=bookings`);
  const list = page.getByRole("region", { name: "Class list" });
  await expect(list).toContainText(name);
  await expect(list.getByText("On hold").filter({ visible: true })).toBeVisible();
  await expect(list).not.toContainText("See the front desk first.");

  // Ending it: they can book again.
  await open(page, `/people/${person.id}`);
  await holds.getByRole("button", { name: "End it now" }).click();
  await expect(holds).toHaveCount(0);
});
