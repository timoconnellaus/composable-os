// The front desk: a walk-in, a member's guest, a sale part paid with credit, its refund, and a fob
// that was lost.

import type { Page } from "@playwright/test";
import { choose, open, staffAccount } from "../e2e/helpers.ts";
import { runMinuteCron } from "../e2e/integration-helpers.ts";
import { classSoon, expect, mailed, member, op, test } from "./gym.ts";

const ZONE = "Australia/Sydney";

/** The basket of two things at the desk, for a member who has credit. */
async function fillBasket(desk: Page, buyer: string) {
  await open(desk, "/s/shop/sell");
  await desk.getByRole("button", { name: /^Grip socks/ }).click();
  await desk.getByRole("button", { name: /^Steel water bottle/ }).click();
  await desk.getByRole("button", { name: "Basket, 2 items" }).click();
  await desk.getByRole("searchbox", { name: "Who is buying" }).fill(buyer);
  await desk
    .getByRole("button", { name: new RegExp(`^${buyer}`) })
    .first()
    .click();
}

test("a walk-in joins today's class, and a member's guest signs and comes in", async ({
  page,
  browser,
  baseURL,
}) => {
  const { page: desk } = await staffAccount(browser, page, baseURL ?? "", "Jo Park", {
    timezoneId: ZONE,
  });
  const zoe = await member(page.request, "Zoe Nash");
  const klass = await classSoon(page.request, "Bodyweight Strength", 45);

  // Somebody new at the door: on file, in the class and ticked in, from Today.
  await open(desk, "/");
  await desk
    .getByRole("button", { name: /Bodyweight Strength/ })
    .first()
    .click();
  await expect(desk).toHaveURL(new RegExp(klass.id));
  await desk.getByRole("button", { name: "Add a walk-in" }).click();
  const walkIn = desk.getByRole("dialog", { name: "Add a walk-in" });
  await walkIn.getByRole("textbox", { name: "First name, if they are new" }).fill("Petra");
  await walkIn.getByRole("textbox", { name: "Last name (optional)" }).fill("Lindqvist");
  await walkIn.getByRole("button", { name: "Add to the class" }).click();
  await expect(desk.getByRole("checkbox", { name: "Came: Petra Lindqvist" })).toBeChecked();

  // A member is in, and brings somebody, who reads and signs on their own phone first.
  await op(page.request, "visit.checkIn", { personId: zoe.id });
  await open(desk, "/s/core/door");
  await expect(desk.getByText("Bodyweight Strength")).toBeVisible();
  await desk.getByRole("button", { name: "Bring a guest" }).click();
  const bring = desk.getByRole("dialog", { name: "Bring a guest" });
  await bring.getByRole("combobox", { name: "Who is bringing them?" }).fill(zoe.name);
  await bring.getByRole("option", { name: new RegExp(zoe.name) }).click();
  await bring.getByRole("textbox", { name: "First name" }).fill("Remy");
  await bring.getByRole("textbox", { name: "Last name" }).fill("Okoro");
  await bring.getByRole("textbox", { name: "Email" }).fill("remy.okoro@example.com");
  await bring.getByRole("button", { name: "Book them in" }).click();
  const booked = desk.getByRole("dialog", { name: "Remy is booked in" });
  await booked.getByRole("button", { name: "Done" }).click();
  await runMinuteCron(page.request);
  const link = await mailed("remy.okoro@example.com", /(http\S+\/guest\/\S+)/);

  const phone = await browser.newContext({
    storageState: { cookies: [], origins: [] },
    viewport: { width: 390, height: 844 },
  });
  const guest = await phone.newPage();
  await guest.goto(link);
  await expect(
    guest.getByRole("heading", { name: "Zoe is bringing you to Kestrel Lane Gym" }),
  ).toBeVisible();
  await choose(guest.getByRole("combobox", { name: "Day" }), "4");
  await choose(guest.getByRole("combobox", { name: "Month" }), "March");
  await choose(guest.getByRole("combobox", { name: "Year" }), "1994");
  // After day 1 the gym has a waiver, and a guest signs it too. This day alone has none.
  const coming = guest.getByRole("button", { name: /^(I'm coming|Next, read and sign)$/ });
  const signs = (await coming.textContent())?.startsWith("Next");
  await coming.click();
  if (signs) {
    await guest.getByRole("checkbox", { name: "I have read this and I agree" }).click();
    await guest.getByRole("textbox", { name: /First name/ }).fill("Remy");
    await guest.getByRole("textbox", { name: /Last name/ }).fill("Okoro");
    await guest.getByRole("button", { name: "Sign, I'm coming" }).click();
  }
  await expect(guest.getByRole("heading", { name: /^You're set for/ })).toBeVisible();

  await desk.getByRole("button", { name: "Check Remy Okoro in" }).click();
  await expect(desk.getByText("Checked in by staff, guest of Zoe Nash")).toBeVisible();
});

test("the desk takes credit and cash for a sale, it is refunded, and a lost fob is replaced", async ({
  page,
  browser,
  baseURL,
}) => {
  const account = await staffAccount(browser, page, baseURL ?? "", "Sam Ode", {
    timezoneId: ZONE,
  });
  const desk = account.page;
  const zoe = await member(page.request, "Zoe Nash");

  // An owner gives credit. Past the month's limit it waits in Approvals, which they may say yes to.
  await open(page, `/people/${zoe.id}?tab=payments`);
  await page.getByRole("button", { name: "Give credit" }).click();
  const give = page.getByRole("dialog", { name: "Give credit" });
  await give.getByRole("textbox", { name: /^Amount/ }).fill("20");
  await give.getByRole("textbox", { name: "Why" }).fill("Helped pack up");
  await give.getByRole("button", { name: "Give credit" }).click();
  await give.getByRole("link", { name: "Open Approvals" }).click();
  const asked = page.getByRole("region", { name: "Change set from Kit Lane" });
  await expect(asked.getByText("$20.00")).toBeVisible();
  await asked.getByRole("button", { name: "Approve" }).click();
  await expect(asked.getByText("Applied 1 change.")).toBeVisible();

  // Nobody sells until they are let to take payments, and the screen says so before a sale.
  await fillBasket(desk, zoe.name);
  await expect(desk.getByText(/^You can't take payments yet\./)).toBeVisible();
  await open(page, "/settings/users");
  await page
    .getByRole("listitem")
    .filter({ hasText: "Sam Ode" })
    .getByRole("button", { name: "Permissions" })
    .click();
  const may = page.getByRole("dialog", { name: "Permissions for Sam Ode" });
  await may.getByRole("checkbox", { name: /^Take payments at the desk/ }).click();
  await may.getByRole("button", { name: "Save" }).click();
  await expect(may).toHaveCount(0);

  await fillBasket(desk, zoe.name);
  await desk.getByRole("switch", { name: "Use their credit ($20.00)" }).click();
  await desk.getByRole("radio", { name: "Cash" }).click();
  await desk.getByRole("button", { name: "Take $27.00" }).click();
  await expect(desk.getByText("Sold to Zoe Nash. $47.00 paid.")).toBeVisible();
  await desk.getByRole("button", { name: "See the order" }).click();
  await expect(desk.getByRole("heading", { name: "Order for Zoe Nash" })).toBeVisible();

  // All of it comes back: the credit by itself, the cash by hand, and both are on the order.
  await open(page, new URL(desk.url()).pathname);
  await page.getByRole("button", { name: "Refund" }).click();
  const refund = page.getByRole("dialog", { name: "Refund" });
  await expect(
    refund.getByText("Give back $27.00 in cash yourself. This records that you did."),
  ).toBeVisible();
  await refund.getByRole("textbox", { name: "Reason" }).fill("Brought it all back");
  await refund.getByRole("button", { name: "Ask for refund" }).click();
  await expect(refund.getByText(/you gave back \$27\.00 in cash\. \$20\.00 is back/)).toBeVisible();
  await refund.getByRole("button", { name: "Done" }).click();
  await expect(page.getByTestId("order-state")).toHaveText("Refunded");

  // The doors of the made-up lock company, with fobs: one is lost, and its number stops working.
  await op(page.request, "integration.setVendor", { vendor: "doors", enabled: true });
  const { connection } = await op<{ connection: { id: string } }>(
    page.request,
    "connection.create",
    { vendor: "doors", scope: "org" },
  );
  await op(page.request, "connection.bindResource", { id: connection.id, url: "doors://site" });
  await open(page, "/settings/doors");
  await page.getByRole("button", { name: "Look for doors" }).click();
  await expect(page.getByRole("link", { name: /Front door/ })).toBeVisible();
  const { doors } = await op<{ doors: { id: string; name: string }[] }>(
    page.request,
    "door.linked.list",
  );
  const front = doors.find((door) => door.name === "Front door");
  await op(page.request, "door.linked.update", { id: front?.id, live: true, exitChecked: true });
  await op(page.request, "door.settings.update", { way: "door", byCard: true });
  await open(desk, `/people/${zoe.id}?tab=bookings`);
  const fobs = desk.getByRole("region", { name: "Cards and fobs" });
  await fobs.getByRole("button", { name: "Give a card or fob" }).click();
  await fobs.getByRole("textbox", { name: "Number on the card or fob" }).fill("7700112233");
  await fobs.getByRole("button", { name: "Give it" }).click();
  await fobs.getByRole("button", { name: "Stop card 2233" }).click();
  await desk.getByRole("menuitem", { name: "It's lost" }).click();
  await expect(fobs.getByText("Lost", { exact: true })).toBeVisible();
  await fobs.getByRole("button", { name: "Give a card or fob" }).click();
  await fobs.getByRole("textbox", { name: "Number on the card or fob" }).fill("7700114455");
  await expect(
    fobs.getByRole("checkbox", { name: "Add $25.00 to their next payment" }),
  ).toBeChecked();
  await fobs.getByRole("button", { name: "Give it" }).click();
  await expect(fobs.getByText("Card 4455", { exact: true })).toBeVisible();
});
