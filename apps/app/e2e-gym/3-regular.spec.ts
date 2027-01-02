// Someone who trains every week: the same class booked every week, one cancelled too late, a full
// class waited for and got, a workout written down, and a challenge joined.
import { choose, open } from "../e2e/helpers.ts";
import { runMinuteCron } from "../e2e/integration-helpers.ts";
import { expect, member, op, openApp, openClass, openTab, signInToApp, test } from "./gym.ts";

const NAME = "Aria Nash";

test("a regular repeats a class, cancels late and gets a waited-for place", async ({
  page,
  browser,
}) => {
  const who = await member(page.request, NAME);
  const bookings = async (...also: unknown[]) =>
    (
      await op<{ items: { id: string; values: { class: string; state: string } }[] }>(
        page.request,
        "record.list",
        { object: "bookings.booking", filter: { and: also }, limit: 5 },
      )
    ).items;
  const mine = { field: "person", op: "eq", value: who.id };
  const app = await openApp(browser);
  await signInToApp(app, page.request, who.email);

  // Every week from its own page: the first one is theirs and the rest book themselves.
  await openClass(app, /^Bodyweight Strength, .*places left$/);
  await app.getByRole("switch", { name: /Books itself each week/ }).click();
  await app.getByRole("button", { name: /^Book every / }).click();
  await expect(app.getByText(/^Bodyweight Strength, every \w+day/)).toBeVisible();
  await openTab(app, "Calendar");
  const weekly = app.getByRole("button", {
    name: /Bodyweight Strength (?!.*books on).*Every \w+day/,
  });
  await expect(weekly.first()).toBeVisible();

  // The gym asks for more notice than is left: the app says what a late cancel costs, then does it.
  await open(page, "/settings/business/classes");
  const free = page.getByRole("combobox", { name: "Free to cancel until", exact: true });
  await choose(free, "Another…");
  const other = page.getByRole("dialog", { name: "Free to cancel until" });
  await other.getByRole("spinbutton", { name: "How long" }).fill("7");
  await choose(other.getByRole("combobox"), "days");
  await other.getByRole("button", { name: "Save" }).click();
  await expect(free).toHaveText(/^(7 days|1 week)$/);
  await openTab(app, "Calendar");
  await weekly.first().click();
  await app.getByRole("button", { name: "Cancel booking" }).click();
  await expect(app.getByText("This is a late cancel")).toBeVisible();
  await expect(app.getByText(/It still uses the class/)).toBeVisible();
  await app.getByRole("button", { name: "Cancel anyway" }).click();
  const late = { field: "state", op: "eq", value: "late_cancelled" };
  await expect.poll(async () => (await bookings(mine, late)).length).toBe(1);
  await choose(free, "4 hours");
  await expect(free).toHaveText("4 hours");

  // A full class: they wait, somebody else drops out, and the place is theirs.
  await openClass(app, /^(Kettlebell Conditioning|Handstands).* · full/);
  await app.getByRole("button", { name: "Join the waitlist" }).click();
  await expect(app.getByText(/You're 1st in line/)).toBeVisible();
  const waits = { field: "state", op: "eq", value: "waiting" };
  await expect.poll(async () => (await bookings(mine, waits)).length).toBe(1);
  const [waiting] = await bookings(mine, waits);
  const klass = { field: "class", op: "eq", value: waiting?.values.class };
  const [dropsOut] = await bookings(klass, { field: "state", op: "eq", value: "booked" });
  await op(page.request, "x.bookings.cancelFor", { bookingId: dropsOut?.id });
  await runMinuteCron(page.request);
  await expect
    .poll(async () => (await bookings(mine, klass))[0]?.values.state, { timeout: 30_000 })
    .toBe("booked");
  await openTab(app, "Calendar");
  await expect(app.getByText("On the waitlist")).toHaveCount(0);

});

test("a regular writes down a workout and joins the gym's challenge", async ({ page, browser }) => {
  const who = await member(page.request, NAME);
  const app = await openApp(browser);
  await signInToApp(app, page.request, who.email);

  // A workout of their own, and the best that comes of it.
  await openTab(app, "Training");
  await app.getByRole("button", { name: "Start a workout" }).click();
  await app.getByRole("button", { name: /^New workout/ }).click();
  await app.getByRole("checkbox", { name: "Goblet squat" }).first().click();
  await app.getByRole("button", { name: /^Done/ }).click();
  await app.getByRole("textbox", { name: "Set 1, kg, Goblet squat" }).fill("16");
  await app.getByRole("textbox", { name: "Set 1, Reps, Goblet squat" }).fill("10");
  await app.getByRole("checkbox", { name: "Set 1, Goblet squat, done" }).click();
  await app.getByRole("button", { name: "Finish" }).click();
  await app.getByRole("button", { name: "Save workout" }).click();
  await expect(app.getByRole("button", { name: /^This week, [1-3] of 3 workouts/ })).toBeVisible();
  await expect(app.getByText("16 kg", { exact: true })).toBeVisible();

  // The gym's challenge, from Home.
  await openTab(app, "Home");
  await app.getByRole("button", { name: /^Challenge: 20 classes/ }).click();
  await app.getByRole("button", { name: "Join", exact: true }).click();
  await expect(app.getByRole("button", { name: "Leave this challenge" })).toBeVisible();
});
