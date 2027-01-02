// A coach: ticks a class off with no signal, marks a one to one done and books the next, has a
// stand-in take it, and asks a client for a weekly update, reads it and answers.

import type { Browser, Page } from "@playwright/test";
import { localInstant } from "../../../packages/demo-data/src/index.ts";
import { choose, open, staffAccount } from "../e2e/helpers.ts";
import { expect, gymDay, member, op, openApp, openTab, signInToApp, test } from "./gym.ts";

const COACH = "Marcus Ferreira";
const ZONE = "Australia/Sydney";

/** One of the gym's own records, by what its list calls it. */
async function named(page: Page, object: string, name: string, field = "name"): Promise<string> {
  const { items } = await op<{ items: { id: string }[] }>(page.request, "record.list", {
    object,
    filter: { field, op: "eq", value: name },
    limit: 1,
  });
  expect(items[0], `${name} is in the demo gym`).toBeDefined();
  return items[0]?.id ?? "";
}

/** The coach signed in on their phone, with the gym's Coach role. */
const coachPhone = (browser: Browser, page: Page, baseURL = "") =>
  staffAccount(browser, page, baseURL, COACH, {
    packRole: "programs.staffmember",
    timezoneId: ZONE,
    phone: true,
  });

test("a coach ticks a class with no signal, and a stand-in takes their one to one", async ({
  page,
  browser,
  baseURL,
}) => {
  const coach = await coachPhone(browser, page, baseURL);
  const grace = await member(page.request, "Grace Price");

  // The owner joins the coach's sign-in to the coach on the timetable.
  const coachId = await named(page, "bookings.staffmember", COACH);
  await open(page, `/x/bookings.staffmember/${coachId}`);
  await page.getByRole("button", { name: "Edit Details" }).click();
  await choose(page.getByRole("combobox", { name: "Staff account" }), COACH);
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByRole("button", { name: "Edit Details" })).toBeVisible();

  // And says who takes private coaching.
  await open(page, "/s/bookings/oneToOneSetup");
  await page.getByText("Private coaching").first().click();
  await page.getByRole("button", { name: COACH }).click();
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByText(/^Saved/)).toBeVisible();

  // Today: one to one with Grace, under way, then a class she is in.
  const quarter = 15 * 60_000;
  const now = Math.floor(Date.now() / quarter) * quarter;
  const at = (minutes: number) => new Date(now + minutes * 60_000).toISOString();
  const types = await op<{ items: { id: string; values: { location?: string } }[] }>(
    page.request,
    "record.list",
    {
      object: "bookings.class",
      filter: { field: "title", op: "eq", value: "Kettlebell Conditioning" },
      limit: 1,
    },
  );
  const like = (types.items[0]?.values ?? {}) as Record<string, unknown>;
  const title = "Kettlebell Conditioning";
  const klass = await op<{ id: string }>(page.request, "record.create", {
    object: "bookings.class",
    values: {
      classType: like.classType,
      title,
      startsAt: at(60),
      endsAt: at(105),
      timezone: ZONE,
      location: like.location,
      staffMember: coachId,
      places: 12,
    },
  });
  await op(page.request, "x.bookings.bookFor", {
    classId: klass.id,
    personId: grace.id,
    anyway: { rules: ["closed"], reason: "Asked at the desk" },
  });
  const coaching = await named(page, "bookings.service", "Private coaching", "title");
  const first = await op<{ result: string }>(page.request, "x.bookings.bookAppointment", {
    personId: grace.id,
    serviceId: coaching,
    startsAt: at(0),
    staffMemberId: coachId,
    paidAtDesk: true,
  });
  expect(first).toMatchObject({ result: "booked" });

  // The class opens from Today. With no signal the tick stays on the phone, then goes by itself.
  await open(coach.page, "/");
  await coach.page
    .getByRole("button", { name: new RegExp(title) })
    .first()
    .click();
  const came = coach.page.getByRole("checkbox", { name: `Came: ${grace.name}` });
  await expect(came).toBeVisible();
  await coach.context.setOffline(true);
  await came.click();
  await expect(coach.page.getByText("No signal. 1 tick is kept here")).toBeVisible();
  await coach.context.setOffline(false);
  await expect(coach.page.getByText("Signal is back: 1 tick sent.")).toBeVisible({
    timeout: 40_000,
  });
  await open(page, `/s/bookings/classList?record=${klass.id}`);
  await expect(page.getByRole("checkbox", { name: `Came: ${grace.name}` })).toBeChecked();

  // The one to one: done, and the next one booked a week on.
  await open(coach.page, "/s/bookings/oneToOnes");
  await coach.page
    .getByRole("button", { name: new RegExp(grace.name) })
    .first()
    .click();
  await coach.page.getByRole("button", { name: "Mark done" }).click();
  const next = coach.page.getByRole("dialog", { name: "Book Grace's next?" });
  await next.getByRole("button", { name: "Book", exact: true }).click();
  await expect(coach.page.getByText(/^Grace is booked, /)).toBeVisible();

  // The coach will be away from a time Matilda has with them: somebody else takes it, and Matilda is told
  // who. Grace's, a week from now, can only go to somebody else if they work then.
  let day = 3;
  while ([0, 6].includes(new Date(`${gymDay(day)}T00:00:00Z`).getUTCDay())) day += 1;
  const matilda = await member(page.request, "Matilda Murphy");
  const second = await op<{ result: string }>(page.request, "x.bookings.bookAppointment", {
    personId: matilda.id,
    serviceId: coaching,
    startsAt: localInstant(gymDay(day), "14:00", ZONE),
    staffMemberId: coachId,
    paidAtDesk: true,
  });
  expect(second).toMatchObject({ result: "booked" });
  await open(page, "/s/bookings/cover");
  await choose(page.getByRole("combobox", { name: "Who is away" }), COACH);
  await expect(page.getByText(/Matilda Murphy/).first()).toBeVisible();
  await page.getByRole("button", { name: /^Cover [12] bookings? and tell them$/ }).click();
  await expect(page.getByText(/^(1 booking has|2 bookings have) a stand-in\./)).toBeVisible();
  const app = await openApp(browser);
  await signInToApp(app, page.request, matilda.email);
  await openTab(app, "Calendar");
  await app
    .getByRole("button", { name: /Private coaching/ })
    .first()
    .click();
  await expect(app.getByText(/^Marcus is away\. .+ can take you/)).toBeVisible();
  await expect(app.getByText(/You can still cancel for free/)).toBeVisible();
});

test("a coach asks for a weekly update, and answers it", async ({ page, browser, baseURL }) => {
  const coach = await coachPhone(browser, page, baseURL);
  const sophie = await member(page.request, "Sophie Ellis");
  // Sophie's program is this coach's now.
  const { items } = await op<{ items: { id: string }[] }>(page.request, "record.list", {
    object: "programs.assignment",
    filter: { field: "person", op: "eq", value: sophie.id },
    limit: 1,
  });
  await op(page.request, "record.update", {
    object: "programs.assignment",
    id: items[0]?.id,
    values: { coach: coach.id },
  });

  // What to ask and the day it is due, which is today.
  await open(coach.page, "/s/programs/updates");
  await coach.page.getByRole("button", { name: "Questions and days" }).click();
  await coach.page.getByRole("button", { name: new RegExp(sophie.name) }).click();
  const today = new Intl.DateTimeFormat("en-AU", { weekday: "long", timeZone: "UTC" }).format(
    new Date(`${gymDay()}T00:00:00Z`),
  );
  await choose(coach.page.getByRole("combobox", { name: "Due on" }), today);
  await choose(coach.page.getByRole("combobox", { name: "Due by" }), "10:00 pm");
  await coach.page.getByRole("button", { name: "Start asking" }).click();
  await expect(coach.page.getByRole("heading", { name: "Weekly updates" })).toBeVisible();

  // Sophie answers in the app.
  const app = await openApp(browser);
  await signInToApp(app, page.request, sophie.email);
  const asked = app.getByRole("button", { name: /^Weekly update For Marcus/ });
  await expect(async () => {
    await openTab(app, "Training");
    await expect(asked).toBeVisible({ timeout: 4_000 });
  }).toPass({ timeout: 40_000 });
  await asked.click();
  await expect(app.getByRole("heading", { name: "How did training go?" })).toBeVisible();
  await app.getByRole("radio", { name: "4" }).click();
  await expect(app.getByRole("heading", { name: "How did you sleep?" })).toBeVisible();
  await app.getByRole("radio", { name: "3" }).click();
  await app.getByRole("textbox", { name: "Your answer" }).fill("My left shoulder");
  await app.getByRole("button", { name: "Next" }).click();
  await expect(app.getByRole("heading", { name: "What do you need from me?" })).toBeVisible();
  await app.getByRole("textbox", { name: "Your answer" }).fill("A lighter press day");
  await app.getByRole("button", { name: "Send to Marcus" }).click();
  await expect(app.getByRole("button", { name: /^Sent to Marcus/ })).toBeVisible();

  // The coach reads it and writes back, and Sophie sees the reply.
  await open(coach.page, "/s/programs/updates");
  await coach.page.getByRole("button", { name: new RegExp(`^${sophie.name}`) }).click();
  await expect(coach.page.getByRole("cell", { name: "My left shoulder" })).toBeVisible();
  await coach.page.getByRole("textbox", { name: "Reply to Sophie" }).fill("Press is lighter now.");
  await coach.page.getByRole("button", { name: "Send reply" }).click();
  await expect(coach.page.getByRole("heading", { name: "Replied" })).toBeVisible();
  await openTab(app, "Training");
  await app.getByRole("button", { name: /^Marcus replied/ }).click();
  await expect(app.getByText("Press is lighter now.")).toBeVisible();
});
