// A new person: a free class from the gym's website, the waiver, the starter course, then a plan
// and its first payment, in the phone app. The gym's side of it is the owner's own screens.
import { choose } from "../e2e/helpers.ts";
import { block, expect, member, openApp, openTab, payFromApp, signInToApp, test } from "./gym.ts";

const NAME = "Hana Ridgeway";
const EMAIL = "hana.ridgeway@example.com";

test("a new person tries a free class, signs, takes the starter course and joins", async ({
  page,
  browser,
}) => {
  // The gym gives a free first class, in every kind of class.
  await page.goto("/settings/business/classes");
  const free = page.getByRole("combobox", { name: /never been can book a free class/ });
  await choose(free, "every class type");
  await expect(free).toHaveText("every class type");

  // And asks for its waiver before anyone buys a plan or a pass.
  await page.goto("/settings/agreements");
  await page.getByLabel("Title").fill("Kestrel Lane waiver");
  await choose(page.getByRole("combobox", { name: "Kind" }), "Waiver");
  await page.getByRole("button", { name: "Create draft" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Kestrel Lane waiver" })).toBeVisible();
  await page.locator("main [contenteditable=true]").click();
  await page.keyboard.type("Training has risks. I will tell a coach about any injury.");
  await page
    .getByLabel("The words beside the box", { exact: true })
    .fill("I have read this and I agree");
  await page.getByRole("button", { name: "Save working copy" }).click();
  await page.getByRole("button", { name: "Publish version 1" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Publish" }).click();
  const buying = page.getByRole("checkbox", { name: /Buying a membership or a pass/ });
  await buying.click();
  await expect(buying).toBeChecked();

  // On the website, with no account: pick a class, say who you are, no card.
  const visitor = await (
    await browser.newContext({ storageState: { cookies: [], origins: [] } })
  ).newPage();
  await visitor.goto(
    block("bookings-free-class", "FreeClass", { Turnstile: "test", signedIn: false }),
  );
  await visitor
    .getByRole("button", { name: /^Choose .*Mobility/ })
    .first()
    .click();
  await visitor.getByLabel("First name").fill("Hana");
  await visitor.getByLabel("Last name").fill("Ridgeway");
  await visitor.getByLabel("Mobile number").fill("0491 570 158");
  await visitor.getByLabel("Email", { exact: true }).fill(EMAIL);
  await choose(visitor.getByLabel("Day", { exact: true }), "12");
  await choose(visitor.getByLabel("Month", { exact: true }), "March");
  await choose(visitor.getByLabel("Year", { exact: true }), "1994");
  await visitor.getByRole("radio", { name: "No" }).click();
  await visitor.getByRole("button", { name: "Book free class" }).click();
  await expect(visitor.getByRole("heading", { name: "You're booked, Hana" })).toBeVisible();

  // In the phone app, by a code to the same email: the class is there.
  const app = await openApp(browser);
  await signInToApp(app, page.request, EMAIL);
  await expect(app.getByRole("button", { name: /^Next Mobility/ })).toBeVisible();

  // The starter course: the waiver comes first, then it is paid for.
  await openTab(app, "Account");
  await app.getByRole("button", { name: "Plans and passes" }).click();
  await expect(app.getByText(/Half price to start/).first()).toBeVisible();
  await app.getByRole("button", { name: /^Foundations/ }).click();
  await app.getByRole("button", { name: "Pay $160.00" }).click();
  await expect(app.getByRole("heading", { name: "Kestrel Lane waiver" })).toBeVisible();
  await app.getByRole("checkbox", { name: "I have read this and I agree" }).click();
  await app.getByRole("textbox", { name: /First name/ }).fill("Hana");
  await app.getByRole("textbox", { name: /Last name/ }).fill("Ridgeway");
  await app.getByRole("button", { name: "Agree and pay" }).click();
  await payFromApp(app, "Pay $160.00");
  await expect(app.getByText("Paid. Foundations is yours.")).toBeVisible();

  // Now they have paid they are not new: an offer for new people is not shown to them again.
  await expect(app.getByText(/Half price to start/)).toHaveCount(0);

  // They join a plan, and the first payment is taken: what the page said, and nothing else.
  await app.getByRole("button", { name: /^Two a week/ }).click();
  await expect(app.getByText("$78.00 today, then $78 every 2 weeks")).toBeVisible();
  await payFromApp(app, "Join, $78.00 today");
  await expect(app.getByText("Paid. You've joined Two a week.")).toBeVisible();
  await openTab(app, "Account");
  await app.getByRole("button", { name: /^Memberships and passes/ }).click();
  await expect(app.getByText("2 of 2 left this week")).toBeVisible();
  await expect(app.getByText("8 left")).toBeVisible();

  // The gym sees the same: what they hold, and the starter course for a coach to start.
  const { id } = await member(page.request, NAME);
  await page.goto(`/people/${id}`);
  const holds = page.getByRole("region", { name: "Memberships and passes" });
  await expect(holds.getByText("2 of 2 left this week")).toBeVisible();
  await holds.getByRole("button", { name: "Start it" }).click();
  await expect(holds.getByRole("button", { name: "Start it" })).toHaveCount(0);
});
