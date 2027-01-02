// The owner: a second address, a day closed for everyone, a price that goes up for people who join
// from now on, and reading how the month went.

import type { APIRequestContext } from "@playwright/test";
import { choose, open } from "../e2e/helpers.ts";
import { runMinuteCron } from "../e2e/integration-helpers.ts";
import { expect, gymDay, mailed, op, test } from "./gym.ts";

interface Row {
  id: string;
  values: Record<string, unknown>;
}

const MAIN = "Kestrel Lane Gym";

/** The first day, from nine ahead, somebody has a place in a class at the main gym, and who. */
async function dayWithBookings(request: APIRequestContext) {
  const { items: places } = await op<{ items: { id: string; name: string }[] }>(
    request,
    "location.list",
    {},
  );
  const main = places.find((p) => p.name === MAIN)?.id;
  for (let days = 9; days < 14; days += 1) {
    const day = gymDay(days);
    // The morning in Sydney is the day before in UTC.
    const { items } = await op<{ items: Row[] }>(request, "record.list", {
      object: "bookings.booking",
      filter: {
        and: [
          { field: "state", op: "eq", value: "booked" },
          { field: "location", op: "eq", value: main },
          { field: "bookedStart", op: "gte", value: `${day}T00:00:00.000Z` },
          { field: "bookedStart", op: "lt", value: `${day}T12:00:00.000Z` },
        ],
      },
      limit: 20,
    });
    const { items: closed } = await op<{ items: Row[] }>(request, "record.list", {
      object: "bookings.closure",
      filter: {
        and: [
          { field: "fromDate", op: "lte", value: day },
          { field: "untilDate", op: "gte", value: day },
        ],
      },
      limit: 1,
    });
    if (items[0] && !closed.length) return { day, person: String(items[0].values.person) };
  }
  throw new Error("nobody is booked nine to thirteen days ahead");
}

test("a second address opens, and a day closes with everyone booked told why", async ({ page }) => {
  // The new address is asked what each plan does there, once.
  await open(page, "/settings/locations/new");
  await page.getByRole("textbox", { name: "Name", exact: true }).fill("Mill Street");
  await page.getByRole("textbox", { name: "Address" }).fill("4 Mill Street, Kestrel Bay");
  await page.getByRole("button", { name: "Next" }).click();
  const plans = page.getByRole("radiogroup");
  await expect(plans.first()).toBeVisible();
  for (const plan of await plans.all()) await plan.getByRole("radio", { name: "Yes" }).click();
  await page.getByRole("button", { name: "Add", exact: true }).last().click();
  await expect(page.getByRole("heading", { name: "Mill Street", level: 1 })).toBeVisible();
  // Going back never offers to add it a second time.
  await page.goBack();
  await expect(page).not.toHaveURL(/locations\/new/);

  const { day, person } = await dayWithBookings(page.request);
  const { emails } = await op<{ emails: { email: string }[] }>(page.request, "person.get", {
    id: person,
  });
  await open(page, "/settings/opening-hours");
  await page.getByRole("link", { name: "Add a special day" }).click();
  await page.getByRole("textbox", { name: "Day", exact: true }).fill(day);
  await page.getByRole("textbox", { name: "Name", exact: true }).fill("Staff day");
  await choose(page.getByRole("combobox", { name: "Members can get in" }), "Closed");
  await choose(page.getByRole("combobox", { name: "Classes" }), /^Cancel/);
  await expect(
    page.getByText(/bookings? will be cancelled\. Everyone booked is emailed/),
  ).toBeVisible();
  await page.getByRole("button", { name: "Save" }).click();
  await expect(page.getByRole("link", { name: /^Staff day .*Closed, no classes/ })).toBeVisible();

  await runMinuteCron(page.request);
  await mailed(emails[0]?.email ?? "", /(Staff day)/);
  // The other address is open: everyone's calendar names the one that is not.
  await open(page, "/s/bookings/timetable");
  const line = page.getByText(new RegExp(`: ${MAIN} is closed\\.$`));
  for (let week = 0; week < 2 && !(await line.isVisible()); week += 1) {
    await page.getByRole("button", { name: "Next week" }).click();
    await line.waitFor({ timeout: 10_000 }).catch(() => undefined);
  }
  await expect(line).toBeVisible();
});

test("a price goes up for people who join from now on, and the month is read in words", async ({
  page,
}) => {
  await open(page, "/s/memberships/plans");
  await page.getByRole("button", { name: /^Unlimited/ }).click();
  const price = page.getByRole("textbox", { name: "Price 2" });
  const before = Number(await price.inputValue());
  await price.fill(String(before + 6));
  await expect(page.getByText(/members keep the price they joined at/)).toBeVisible();
  await page.getByRole("button", { name: "Save" }).click();
  await expect(page.getByText("Unlimited is saved")).toBeVisible();

  // Raising it for people who have joined starts off, and says who to ask first.
  await open(page, "/tell/new");
  await page.getByRole("radio", { name: "A price" }).click();
  await expect(page.getByText("New prices are switched off").first()).toBeVisible();
  await expect(page.getByText(/Ask a lawyer first/)).toBeVisible();
  await expect(page.getByRole("button", { name: /^Send/ })).toBeDisabled();

  // The month: who came, what comes in, and whose payment failed, in words a person reads.
  await open(page, "/dashboards");
  await page.getByRole("link", { name: /^Bookings/ }).click();
  await expect(page.getByText("Attendance by class type", { exact: true })).toBeVisible();
  await expect(page.getByRole("columnheader", { name: "Late cancels" })).toBeVisible();
  await open(page, "/dashboards");
  await page.getByRole("link", { name: /^Memberships/ }).click();
  await expect(page.getByText("Active members")).toBeVisible();
  await expect(page.getByRole("cell", { name: "Past due" }).first()).toBeVisible();
  await expect(page.getByText(/late_cancels|past_due|no_shows/)).toHaveCount(0);

  // What people paid, by name.
  await open(page, "/orders");
  const first = page.getByTestId("order-row").first().getByRole("link");
  await expect(first).not.toHaveText(/@|ord_/);
});
