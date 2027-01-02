// Someone who owes: a payment fails, their bookings go on hold, they pay from the app, and they book.
import { choose, open } from "../e2e/helpers.ts";
import {
  block,
  expect,
  member,
  nextPayment,
  op,
  openApp,
  openClass,
  openTab,
  signInOnWeb,
  signInToApp,
  test,
} from "./gym.ts";

test("a failed payment holds bookings until it is paid", async ({ page, browser, baseURL }) => {
  // This gym holds bookings from the day a payment fails, not a week after.
  await open(page, "/settings/orders");
  const hold = page.getByRole("combobox", { name: "Bookings go on hold" });
  await choose(hold, "straight away");
  await expect(hold).toHaveText("straight away");

  const who = await member(page.request, "Layla Thorne");
  const owes = async () =>
    (await op<{ people: { name: string }[] }>(page.request, "owing.list", {})).people.some(
      (p) => p.name === who.name,
    );
  const app = await openApp(browser);
  await signInToApp(app, who.email);
  await nextPayment(page.request, who.id, "fail");
  await expect.poll(owes, { timeout: 30_000 }).toBe(true);
  // The gym sees it too, in its list of who owes.
  await open(page, "/owing");
  await expect(page.getByText(who.name).first()).toBeVisible();

  // Booking says why it can't, and where to put it right.
  await openClass(app, /places left$/);
  await app.getByRole("button", { name: "Book class" }).click();
  await expect(app.getByText(/Bookings are on hold\. \$138\.00 is owed\./)).toBeVisible();

  // The row about it opens the plan, whose Pay button opens the gym's website.
  await openTab(app, "Account");
  await app.getByRole("button", { name: /Your payment didn't go through/ }).click();
  const website = app.context().waitForEvent("page");
  await app.getByRole("button", { name: "Pay $138.00" }).click();
  await (await website).close();

  // There, Pay goes to the payment provider's page, where it is paid with any card.
  const web = await signInOnWeb(browser, baseURL ?? "", who.email);
  await web.goto(
    block("memberships-mine", "MyMemberships", { returnUrl: new URL("/", baseURL).href }),
  );
  await web.getByRole("button", { name: "Pay $138.00" }).click();
  await web.waitForURL(/\/fake\/portal\//);
  await nextPayment(page.request, who.id, "recover");
  await expect.poll(owes, { timeout: 30_000 }).toBe(false);
  await openTab(app, "Account");
  await expect(app.getByText("Your payment didn't go through")).toHaveCount(0);

  // The hold is off: they book.
  await openClass(app, /places left$/);
  await app.getByRole("button", { name: "Book class" }).click();
  // Back on the day, which says so and offers to take it back.
  await expect(app.getByRole("button", { name: "Undo" })).toBeVisible();
});
