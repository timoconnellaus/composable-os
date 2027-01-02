// A parent: joins on the phone, adds two children, puts one on a plan, books them in, misses a class
// with notice and uses the make-up class it gives. Then the family that trains already: a grading
// booked and paid for, passed on the day, and the certificate for it.

import type { Page } from "@playwright/test";
import { choose, open } from "../e2e/helpers.ts";
import {
  expect,
  gymDay,
  member,
  op,
  openApp,
  openTab,
  payFromApp,
  signInToApp,
  test,
} from "./gym.ts";

const EMAIL = "rosa.quill@example.com";

/** Adds a child on Account, Add a child: a name, and a date of birth on its wheels. */
async function addChild(app: Page, first: string, born: [string, string, string]) {
  await openTab(app, "Account");
  await app.getByRole("button", { name: "Add a child" }).first().click();
  await app.getByRole("textbox", { name: "First name" }).fill(first);
  await app.getByRole("textbox", { name: "Last name" }).fill("Quill");
  await app.getByRole("button", { name: /Date of birth/ }).click();
  const [day, month, year] = born;
  for (const [wheel, value] of [
    ["Year", year],
    ["Month", month],
    ["Day", day],
  ] as const) {
    await app.getByRole("slider", { name: wheel }).getByText(value, { exact: true }).click();
  }
  await app.getByRole("button", { name: "Save" }).click();
  await app.getByRole("button", { name: "Add them" }).click();
  await app.getByRole("button", { name: "Done" }).click();
}

/** In Book, on a child's name: the first day from `from` days on with the class, booked. */
async function bookFor(app: Page, child: string, from: number, name: RegExp): Promise<string> {
  await openTab(app, "Book");
  await app.getByRole("button", { name: /^Who is it for/ }).click();
  await app.getByRole("dialog").getByText(child, { exact: true }).click();
  const days = app.getByRole("tablist", { name: "Days" }).getByRole("tab");
  const klass = app.getByRole("button", { name });
  for (let day = from; ; day += 1) {
    await days.nth(day).click();
    await expect(app.getByRole("progressbar", { name: "Loading classes" })).toHaveCount(0);
    if (await klass.count()) {
      await klass.first().click();
      await app.getByRole("button", { name: "Book class" }).click();
      await expect(days.nth(day)).toHaveAccessibleName(/, booked/);
      return gymDay(day);
    }
  }
}

test("a parent adds two children, makes up a missed class, and sees a belt earned", async ({
  page,
  browser,
}) => {
  // The gym gives a make-up class for the juniors' missed ones, and for no other kind of class.
  await open(page, "/settings/business/classes");
  const makeUps = page.getByRole("combobox", { name: "Missed classes can be made up for" });
  await choose(makeUps, "chosen class types");
  const juniors = page
    .getByRole("group", { name: "Class types whose missed classes can be made up" })
    .getByRole("checkbox", { name: "Junior Movers" });
  if (!(await juniors.isChecked())) await juniors.click();
  await expect(juniors).toBeChecked();

  const app = await openApp(browser);
  await signInToApp(app, page.request, EMAIL);
  await addChild(app, "Finn", ["4", "May", "2017"]);
  await addChild(app, "Mila", ["9", "August", "2018"]);

  // Finn joins the kids' plan, and the parent pays the first payment.
  await openTab(app, "Account");
  await app.getByRole("button", { name: "Plans and passes" }).click();
  await app.getByRole("button", { name: /^Who is it for/ }).click();
  await app.getByRole("dialog").getByText("Finn", { exact: true }).click();
  await app.getByRole("button", { name: /^Kids/ }).click();
  const join = app.getByRole("button", { name: "Join, $24.00 today" });
  await expect(join).toBeVisible();
  // After day 1 the gym has a waiver, signed for the child first. This day alone has none.
  const { items } = await op<{ items: { kind: string; current: unknown }[] }>(
    page.request,
    "agreement.list",
  );
  if (items.some((one) => one.kind === "waiver" && one.current)) {
    await join.click();
    await app.getByRole("checkbox", { name: /For Finn/ }).click();
    await app.getByRole("textbox", { name: /First name/ }).fill("Rosa");
    await app.getByRole("textbox", { name: /Last name/ }).fill("Quill");
    await payFromApp(app, "Agree and pay");
  } else await payFromApp(app, "Join, $24.00 today");
  await expect(app.getByText("Paid. Finn has joined Kids.")).toBeVisible();

  // Booked in, then away: told what they get before they say so, and given it.
  await bookFor(app, "Finn", 2, /^Junior Movers,/);
  await openTab(app, "Calendar");
  await app
    .getByRole("button", { name: /Junior Movers/ })
    .first()
    .click();
  await app.getByRole("button", { name: "Cancel booking" }).click();
  await expect(app.getByText(/^Finn will get a make-up class\. Use it by/)).toBeVisible();
  await app.getByRole("button", { name: "Cancel booking" }).click();
  await expect(app.getByText(/Finn has got a make-up class\. Use it by/)).toBeVisible();

  // The make-up is on Home until it is used, on a class it can be.
  await openTab(app, "Home");
  await app.getByRole("button", { name: /^Finn .*has 1 make-up/ }).click();
  await app.getByRole("button", { name: /^(?!Finn).*Use by/ }).click();
  await app
    .getByRole("button", { name: /^Book, .*Junior Movers/ })
    .first()
    .click();
  await expect(app.getByText("Booked with your make-up")).toBeVisible();
  await openTab(app, "Calendar");
  await expect(app.getByRole("button", { name: /Junior Movers/ }).first()).toBeVisible();
});

test("a child's grading is booked and paid for, passed on the day, with a certificate", async ({
  page,
  browser,
}) => {
  const parent = await member(page.request, "Priya Nair");
  const app = await openApp(browser);
  await signInToApp(app, page.request, parent.email);
  await openTab(app, "Training");
  await expect(app.getByText("Leo Nair is ready for Orange belt")).toBeVisible();
  await app.getByRole("button", { name: /^Book Leo Nair/ }).click();
  // It opens on Leo's place, not the parent's.
  await expect(app.getByRole("slider", { name: "Leo" })).toHaveText(/1/);
  await expect(app.getByRole("slider", { name: "Me" })).toHaveText(/0/);
  await app.getByRole("button", { name: "Book 1 · $25" }).click();
  await app.getByRole("button", { name: "Pay $25.00" }).click();
  await expect(app.getByText("It's in your calendar.")).toBeVisible();
  await openTab(app, "Training");
  await expect(app.getByText("Place booked")).toBeVisible();

  // The day comes: the grading is moved to today, and the coach passes Leo on its list.
  const { items } = await op<{ items: { id: string }[] }>(page.request, "record.list", {
    object: "ticketing.event",
    filter: { field: "name", op: "eq", value: "Grading" },
  });
  const grading = items[0]?.id ?? "";
  const now = Date.now();
  await op(page.request, "record.update", {
    object: "ticketing.event",
    id: grading,
    values: {
      startsAt: new Date(now - 60_000).toISOString(),
      endsAt: new Date(now + 3_600_000).toISOString(),
    },
  });
  await open(page, `/x/ticketing.event/${grading}`);
  await page.getByRole("tab", { name: "Grading" }).click();
  await page.getByRole("button", { name: "Pass Leo Nair" }).click();
  await expect(page.getByText("Leo Nair passed Orange belt")).toBeVisible();

  // Leo has the belt in the app, and a certificate to keep.
  await openTab(app, "Training");
  await expect(app.getByText(/Orange belt/).first()).toBeVisible();
  await expect(app.getByText("For Green belt")).toBeVisible();
  await app.getByRole("button", { name: "See certificate" }).last().click();
  await expect(app.getByText("Leo Nair").last()).toBeVisible();
  await expect(app.getByText(/Orange belt/).last()).toBeVisible();
  await expect(app.getByRole("button", { name: "Save the certificate" })).toBeVisible();
});
