// Someone leaving: they pause, come back early, then cancel in the app. It says their last day and
// what is left to pay; on that day the plan ends, and with it their way in and their bookings.
import { runMinuteCron } from "../e2e/integration-helpers.ts";
import {
  block,
  expect,
  member,
  nextPayment,
  op,
  openApp,
  openTab,
  signInOnWeb,
  signInToApp,
  test,
} from "./gym.ts";

test("a member pauses, comes back, cancels, and has no way in once it ends", async ({
  page,
  browser,
  baseURL,
}) => {
  const who = await member(page.request, "Lina Shaw");
  const app = await openApp(browser);
  await signInToApp(app, page.request, who.email);
  await expect(app.getByRole("button", { name: "Get in" })).toBeVisible();

  // Paused for a week: the cost, the day it starts again and the classes it gives up are said first.
  await openTab(app, "Account");
  await app.getByRole("button", { name: /^Memberships and passes/ }).click();
  await app.getByRole("button", { name: "Pause membership" }).click();
  await expect(app.getByText(/Cost\. \$5\.00 a week, 1 week/)).toBeVisible();
  await expect(app.getByText("7 of 8 weeks left this year after this.")).toBeVisible();
  await app.getByRole("button", { name: "Pause for 1 week" }).click();
  await expect(
    app.getByText("You can't book or come in while it's paused.", { exact: false }),
  ).toBeVisible();
  await expect(app.getByText("7 of 8 weeks left this year")).toBeVisible();

  // Back the same day, and the page says so without being opened again.
  await app.getByRole("button", { name: "Come back early" }).click();
  await app.getByRole("button", { name: "Come back today" }).click();
  await expect(app.getByText(/Active: next charge on/)).toBeVisible();
  await expect(app.getByText(/^Paused/)).toHaveCount(0);

  // They cancel: the last day, and nothing left to pay.
  await app.getByRole("button", { name: "Cancel membership" }).click();
  await expect(app.getByText("Your last day")).toBeVisible();
  await expect(app.getByText("Nothing left to pay")).toBeVisible();
  await app.getByRole("textbox", { name: /Tell us why/ }).fill("Moving away");
  await app.getByRole("button", { name: "Cancel membership" }).click();
  await expect(app.getByText("Your membership ends")).toBeVisible();
  await expect(app.getByRole("button", { name: "Keep my membership" })).toBeVisible();

  // The last day comes. No payment is taken, and the plan is over.
  const paid = async () =>
    (await op<{ items: unknown[] }>(page.request, "order.list", { personId: who.id, limit: 50 }))
      .items.length;
  const before = await paid();
  await nextPayment(page.request, who.id);
  await runMinuteCron(page.request);
  await openTab(app, "Account");
  await app.getByRole("button", { name: /^Memberships and passes/ }).click();
  await expect(app.getByText(/Not active|Ended/).first()).toBeVisible();
  expect(await paid()).toBe(before);
  await openTab(app, "Home");
  await expect(app.getByRole("button", { name: "Get in" })).toHaveCount(0);

  // On the website it says the same.
  const web = await signInOnWeb(browser, page.request, baseURL ?? "", who.email);
  await web.goto(block("memberships-mine", "MyMemberships"));
  const mine = web.getByRole("region", { name: "Memberships and passes" });
  await expect(mine.getByText(/Not active|Ended/).first()).toBeVisible();
});
