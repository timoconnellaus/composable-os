// Warnings and suspensions (stage 180) end to end, one test per journey: staff warn a member and
// suspend them from their page having seen what it does, the member's class is given back, and
// taking it back books them again. Who may give one, what counts and what is undone are the host's
// (packages/core/test/warnings.test.ts and apps/runner/test/bookings-warnings.test.ts); this is the
// staff's screens over it.
import { type APIRequestContext, expect, test } from "@playwright/test";
import { choose, open, unique } from "./helpers.ts";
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

test("staff warn a member, suspend them, and take it back", async ({ page }) => {
  const person = await op<{ id: string }>(page.request, "person.create", {
    givenName: unique("Priya"),
    familyName: "Nair",
  });
  const { givenName: name } = await op<{ givenName: string }>(page.request, "person.get", {
    id: person.id,
  });
  const title = unique("Mobility ");
  const type = await op<{ id: string }>(page.request, "record.create", {
    object: "bookings.classtype",
    values: { name: title },
  });
  const startsAt = Date.now() + 24 * HOUR;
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
  await op(page.request, "x.bookings.bookFor", {
    classId: klass.id,
    personId: person.id,
    paidAtDesk: true,
  });

  // A warning first: the rule has to be picked, and the message is written ready.
  await open(page, `/people/${person.id}?tab=overview`);
  const warnings = byName(page, "part:person-warnings");
  await warnings.getByRole("link", { name: "Give a warning" }).click();
  await expect(byName(page, "part:warning-step")).toContainText("1st time in 12 months");
  await page.getByRole("button", { name: `Warn ${name}` }).click();
  await expect(page.getByText("Pick a rule, or Something else")).toBeVisible();
  await choose(page.getByRole("combobox", { name: "Which house rule" }), "Something else");
  await page.getByLabel(/^Details, only for staff/).fill("Left the plates out");
  await page.getByRole("button", { name: `Warn ${name}` }).click();
  await expect(page.getByRole("heading", { name: `Warn ${name}?` })).toBeVisible();
  await page.getByRole("button", { name: `Warn ${name}` }).click();
  await expect(warnings.getByRole("listitem")).toHaveCount(1);

  // Then a suspension: what it takes is there before it starts.
  await warnings.getByRole("link", { name: "Give a warning" }).click();
  await expect(byName(page, "part:warning-step")).toContainText("2nd time in 12 months");
  await choose(page.getByRole("combobox", { name: "Which house rule" }), "Something else");
  await page.getByRole("button", { name: `Suspend ${name}` }).click();
  // The 2nd step is a warning, so no day is set: staff choose one.
  await expect(page.getByRole("heading", { name: `Suspend ${name}?` })).toBeVisible();
  const does = byName(page, "part:warning-does");
  await expect(does).toContainText(`${name} can't book or get in`);
  await expect(does).toContainText("1 booking is");
  await expect(does).toContainText(title);
  await page.getByRole("button", { name: `Suspend ${name}` }).click();
  await expect(page.getByText("Suspended until you end it").first()).toBeVisible();
  await expect(warnings.getByRole("listitem")).toHaveCount(2);

  // Taken back from the warning itself: the class still has a place, so they are in it again.
  await warnings.getByRole("button", { name: /Suspended until you end it/ }).click();
  const sheet = page.getByRole("dialog");
  await expect(sheet).toContainText(title);
  await sheet.getByRole("button", { name: "Take it back" }).click();
  await expect(sheet).toContainText("Bookings that still have a place are booked again.");
  await sheet.getByRole("button", { name: "Take it back" }).click();
  await expect(sheet.getByRole("status")).toContainText("Booked again");
  await expect(sheet.getByRole("status")).toContainText(title);
  await sheet.getByRole("button", { name: "Close" }).first().click();
  await expect(warnings).toContainText("Taken back");
  await open(page, `/x/bookings.class/${klass.id}?tab=bookings`);
  await expect(page.getByRole("region", { name: "Class list" })).toContainText(name);
});
