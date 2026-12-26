// Stage 31a steps 3, 6, 7 and 8 end to end, one test per journey (a visitor paying for a class
// on the drop-in block is the last): a member books a class from the
// timetable and cancels it in time, with the membership's use given back; staff book a walk-in
// into a class type only staff book, paid at the desk; and staff link a parent to a child on the
// parent's page, and the parent books the child a class with the child's own pass. The members'
// blocks are the pack's own web blocks, mounted where they sit (`/blocks`, development only),
// calling the host's HTTP surface from the browser as a client app would; the staff's (the desk,
// a coach's class list) are its screens in the admin, opened from its navigation (stage 47). What pays
// for a class is a real pass of the Memberships pack, given by staff.
import {
  type Response as Answer,
  type APIRequestContext,
  type Browser,
  expect,
  type Page,
  test,
} from "@playwright/test";
import {
  choose,
  daytimeZone,
  onItsDay,
  open,
  openPlace,
  openScreen,
  staffAccount,
  unique,
  watchRefusals,
} from "./helpers.ts";
import {
  addFakeResource,
  connectFake,
  connectionId,
  fakeAddress,
  openIntegrations,
  runMinuteCron,
  sentMail,
} from "./integration-helpers.ts";

async function op<T>(
  request: APIRequestContext,
  name: string,
  input: unknown,
  ok = true,
): Promise<T> {
  const response = await request.post(`/api/v1/op/${name}`, {
    data: input,
    headers: { "idempotency-key": crypto.randomUUID() },
  });
  const body = (await response.json()) as { data?: T; error?: { code?: string } };
  if (ok) expect(response.status(), `${name}: ${JSON.stringify(body).slice(0, 300)}`).toBe(200);
  return (ok ? body.data : body.error) as T;
}

const block = (name: string, component: string, props: Record<string, unknown> = {}) =>
  `/blocks?block=${name}&component=${component}&props=${encodeURIComponent(JSON.stringify(props))}`;

const HOUR = 3_600_000;

async function setUp(page: Page) {
  for (const id of ["bookings", "memberships"]) {
    await op(page.request, "extension.install", { id, shipped: true }, false);
  }
}

/** A pass of three classes in all, given to someone by staff. */
async function givePass(page: Page, personId: string) {
  const type = await op<{ id: string }>(page.request, "record.create", {
    object: "memberships.passtype",
    values: { title: unique("Pass "), price: 6000, uses: 3, validDays: 90, status: "on_sale" },
  });
  const given = await op<{ passId: string }>(page.request, "x.memberships.givePass", {
    personId,
    passTypeId: type.id,
    reason: "End-to-end test",
  });
  return { id: given.passId };
}

/** A one-off class `startsIn` ms from now, of a new class type, in `timezone`. */
async function oneOff(
  page: Page,
  startsIn: number,
  typeValues: Record<string, unknown> = {},
  timezone = "UTC",
) {
  const name = unique("Strength ");
  const classType = await op<{ id: string }>(page.request, "record.create", {
    object: "bookings.classtype",
    values: { name, ...typeValues },
  });
  const startsAt = new Date(Date.now() + startsIn).toISOString();
  const klass = await op<{ id: string }>(page.request, "record.create", {
    object: "bookings.class",
    values: {
      classType: classType.id,
      startsAt,
      endsAt: new Date(Date.now() + startsIn + HOUR).toISOString(),
      timezone,
      places: 6,
    },
  });
  return { id: klass.id, name, startsAt };
}

/** A member signed in by the host's code, as a client app signs one in. */
async function signInMember(page: Page, browser: Browser, baseURL: string, email: string) {
  const origin = new URL(baseURL).origin;
  const outbox = fakeAddress("members");
  await openIntegrations(page);
  const connection = await connectFake(page, outbox, "org");
  await addFakeResource(page, connection, "Outbox", outbox);
  await op(page.request, "customer.settings.update", {
    signup: "open",
    emailConnectionId: await connectionId(connection),
  });
  // The host's sign-in mail goes out without review, as the courses spec turns it on.
  await open(page, "/settings/users");
  const signInMail = page.getByTestId("sign-in-mail");
  if ((await signInMail.getAttribute("data-ready")) !== "true") {
    await signInMail.getByRole("switch").click();
    await page
      .getByRole("alertdialog")
      .getByRole("button", { name: "Send without review" })
      .click();
  }
  await expect(signInMail).toHaveAttribute("data-ready", "true");
  const member = await browser.newContext({ baseURL, storageState: { cookies: [], origins: [] } });
  const asked = await member.request.post("/api/customer-auth/email-otp/send-verification-otp", {
    data: { email, type: "sign-in" },
    headers: { origin },
  });
  expect(asked.status(), await asked.text()).toBe(200);
  let code: string | undefined;
  await expect
    .poll(
      async () => {
        const mail = (await sentMail(page.request, outbox)).filter((m) => m.to.includes(email));
        code = /\b(\d{6})\b/.exec(mail.at(-1)?.text ?? "")?.[1];
        return code;
      },
      { timeout: 30_000 },
    )
    .toMatch(/^\d{6}$/);
  const signedIn = await member.request.post("/api/customer-auth/sign-in/email-otp", {
    data: { email, otp: code },
    headers: { origin },
  });
  expect(signedIn.status(), await signedIn.text()).toBe(200);
  return member;
}

test("a member books a class from the timetable and cancels it in time", async ({
  page,
  browser,
  baseURL,
}) => {
  test.setTimeout(180_000);
  await setUp(page);
  const email = `${unique("member")}@members.test`.toLowerCase();
  const person = await op<{ id: string }>(page.request, "person.create", {
    givenName: unique("Member"),
    emails: [{ email }],
  });
  // Their pass: 3 classes in all. Not
  // "a week": a class three hours ahead late on a Sunday is in next week, and `left` reads this
  // week's, so a weekly pass made the test fail at that hour.
  const pass = await givePass(page, person.id);
  // In 3 hours: open (7 days before, the organisation's default) and in time to cancel (late
  // from an hour before).
  const klass = await oneOff(page, 3 * HOUR);
  const left = async () =>
    (
      await op<{ values: { left: number } }>(page.request, "record.get", {
        object: "memberships.pass",
        id: pass.id,
      })
    ).values.left;
  expect(await left()).toBe(3);

  try {
    const member = await signInMember(page, browser, baseURL ?? "", email);
    const memberPage = await member.newPage();
    await memberPage.goto(block("bookings-timetable", "Timetable"));
    const timetable = memberPage.getByRole("region", { name: "Timetable" });
    await onItsDay(timetable, klass.startsAt);
    await timetable.getByRole("button", { name: `Book ${klass.name}` }).click();
    await expect(timetable.getByRole("status")).toContainText(`Booked: ${klass.name}`);
    await expect.poll(left).toBe(2);

    // Cancel: the host says it is in time, then cancels it, and the use is back.
    await timetable.getByRole("button", { name: `Cancel ${klass.name}` }).click();
    await expect(timetable.getByText("Cancelling now is in time")).toBeVisible();
    await timetable.getByRole("button", { name: "Confirm cancel" }).click();
    await expect(timetable.getByRole("status")).toContainText("The class is back");
    await expect.poll(left).toBe(3);
    const bookings = await op<{ items: { values: { state: string; person: string } }[] }>(
      page.request,
      "record.list",
      {
        object: "bookings.booking",
        filter: { field: "class", op: "eq", value: klass.id },
      },
    );
    expect(bookings.items.map((b) => b.values)).toEqual([
      expect.objectContaining({ state: "cancelled", person: person.id }),
    ]);
    // And they can book it again from the timetable.
    await expect(timetable.getByRole("button", { name: `Book ${klass.name}` })).toBeVisible();
    await member.close();
  } finally {
    await op(
      page.request,
      "outbound.setAutoApprove",
      { tag: "fake.signin", enabled: false },
      false,
    );
    await op(page.request, "customer.settings.update", { signup: "invite_only" }, false);
  }
});

// Stage 144: the ages of a class, where a member books and where the desk does.
test("a class for 16 and over asks a member their date of birth once, and the desk may book a 15 year old anyway", async ({
  page,
  browser,
  baseURL,
}) => {
  test.setTimeout(180_000);
  await setUp(page);
  const bornYearsAgo = (years: number) => {
    const day = new Date(Date.now() - 60 * 24 * HOUR);
    return { day: day.getUTCDate(), month: day.getUTCMonth(), year: day.getUTCFullYear() - years };
  };
  const MONTHS = [
    ...["January", "February", "March", "April", "May", "June", "July", "August"],
    ...["September", "October", "November", "December"],
  ];
  const email = `${unique("member")}@members.test`.toLowerCase();
  const adult = await op<{ id: string }>(page.request, "person.create", {
    givenName: unique("Priya"),
    emails: [{ email }],
  });
  await givePass(page, adult.id);
  const klass = await oneOff(page, 3 * HOUR, { agesFrom: 16, agesIn: "years" });

  try {
    const member = await signInMember(page, browser, baseURL ?? "", email);
    const memberPage = await member.newPage();
    await memberPage.goto(block("bookings-timetable", "Timetable"));
    const timetable = memberPage.getByRole("region", { name: "Timetable" });
    await onItsDay(timetable, klass.startsAt);
    const row = timetable.getByRole("button", { name: `Book ${klass.name}` });
    await row.click();
    // Asked in place, once; then the booking goes on.
    const born = bornYearsAgo(38);
    await expect(memberPage.getByText(`${klass.name} is for 16 and over.`)).toBeVisible();
    await choose(memberPage.getByLabel("Day", { exact: true }), String(born.day));
    await choose(memberPage.getByLabel("Month", { exact: true }), MONTHS[born.month] ?? "");
    await choose(memberPage.getByLabel("Year", { exact: true }), String(born.year));
    await memberPage.getByRole("button", { name: "Continue" }).click();
    await expect(timetable.getByRole("status")).toContainText(`Booked: ${klass.name}`);
    await member.close();
  } finally {
    await op(
      page.request,
      "outbound.setAutoApprove",
      { tag: "fake.signin", enabled: false },
      false,
    );
    await op(page.request, "customer.settings.update", { signup: "invite_only" }, false);
  }

  // The desk: the host's sentence in orange, then "Book anyway".
  const zoe = unique("Zoe");
  const teen = await op<{ id: string }>(page.request, "person.create", { givenName: zoe });
  const at15 = bornYearsAgo(15);
  await op(page.request, "person.birthDate.set", {
    personId: teen.id,
    birthDate: `${at15.year}-${String(at15.month + 1).padStart(2, "0")}-${String(at15.day).padStart(2, "0")}`,
  });
  await open(page, "/s/bookings/desk");
  const zone = await page.evaluate(() => Intl.DateTimeFormat().resolvedOptions().timeZone);
  await page
    .getByLabel("Day", { exact: true })
    .fill(new Intl.DateTimeFormat("en-CA", { timeZone: zone }).format(new Date(klass.startsAt)));
  const desk = page.getByRole("region", { name: "Front desk" });
  const form = desk.getByRole("form", { name: "Book someone in" });
  await choose(form.getByLabel("Class"), new RegExp(klass.name));
  await form.getByLabel("Find someone on file").fill(zoe);
  await form.getByRole("radio", { name: new RegExp(`${zoe}.*15 years old`) }).click();
  await form.getByRole("button", { name: "Book them in" }).click();
  await expect(desk.getByText(`${zoe} is 15. ${klass.name} is for 16 and over.`)).toBeVisible();
  await desk.getByLabel(/Why you're letting them in/).fill("Coach has seen them lift");
  await desk.getByRole("button", { name: "Book anyway" }).click();
  await expect(form.getByRole("status")).toHaveText("Booked in.");
  const kept = await op<{ items: { values: Record<string, unknown> }[] }>(
    page.request,
    "record.list",
    { object: "bookings.booking", filter: { field: "person", op: "eq", value: teen.id } },
  );
  expect(kept.items.map((b) => b.values)).toEqual([
    expect.objectContaining({
      state: "booked",
      anywayRules: ["ages"],
      anywayReason: "Coach has seen them lift",
    }),
  ]);
});

// Stage 167: a child under a class's age is asked who comes with them, at the desk as everywhere.
test("staff book a child into a class with the adult who stays, and the class's list names both", async ({
  page,
}) => {
  test.setTimeout(120_000);
  await setUp(page);
  const klass = await oneOff(page, 48 * HOUR, { adultUnder: 13 });
  const leo = unique("Leo");
  const child = await op<{ id: string }>(page.request, "person.create", { givenName: leo });
  const born = new Date();
  born.setUTCFullYear(born.getUTCFullYear() - 9);
  born.setUTCDate(1);
  await op(page.request, "person.birthDate.set", {
    personId: child.id,
    birthDate: born.toISOString().slice(0, 10),
  });
  await open(page, "/s/bookings/desk");
  const zone = await page.evaluate(() => Intl.DateTimeFormat().resolvedOptions().timeZone);
  await page
    .getByLabel("Day", { exact: true })
    .fill(new Intl.DateTimeFormat("en-CA", { timeZone: zone }).format(new Date(klass.startsAt)));
  const desk = page.getByRole("region", { name: "Front desk" });
  const form = desk.getByRole("form", { name: "Book someone in" });
  await choose(form.getByLabel("Class"), new RegExp(klass.name));
  await form.getByLabel("Find someone on file").fill(leo);
  await form.getByRole("radio", { name: new RegExp(leo) }).click();
  await form.getByRole("button", { name: "Book them in" }).click();
  const asked = desk.getByRole("region", { name: `Who is staying with ${leo}?` });
  await asked.getByRole("radio", { name: "Someone else" }).click();
  await asked.getByLabel("Their name").fill("Priya");
  await asked.getByRole("button", { name: "Book them in" }).click();
  await expect(form.getByRole("status")).toHaveText("Booked in.");
  await open(page, `/x/bookings.class/${klass.id}`);
  await page.getByRole("tab", { name: "Bookings" }).click();
  await expect(page.getByRole("region", { name: "Class list" })).toContainText(
    `${leo}, with Priya`,
  );
});

// Stage 47: the desk in the admin, opened from its navigation (no `/blocks`); and the class's list
// as a tab on the class's own page.
test("the owner sees today's classes still to run on Today", async ({ page }) => {
  await open(page, "/");
  await setUp(page);
  // Started ten minutes ago and not ended: still to run, today in any zone after ten past midnight.
  const klass = await oneOff(page, -10 * 60_000);
  await open(page, "/");
  const today = page.getByTestId("today");
  const classes = today.locator('[data-screen="bookings/today"]');
  // An admin's Today is the owner's: today's classes still to run, not those done.
  await expect(classes.getByText("Still to run today")).toBeVisible();
  // A row draws its facts once for a phone and once for a desk: the one this width shows.
  await expect(classes.getByText(klass.name).filter({ visible: true }).first()).toBeVisible();
  // Its own row's count: other tests' classes run today too, with the same count.
  const row = classes
    .locator("div")
    .filter({ hasText: klass.name })
    .filter({ hasText: "0 of 6 booked" })
    .filter({ visible: true })
    .last();
  await expect(row).toBeVisible();
});

test("staff book a walk-in into a class only staff book, paid at the desk", async ({ page }) => {
  test.setTimeout(120_000);
  await setUp(page);
  const klass = await oneOff(page, 2 * HOUR, { staffOnly: true });
  await openScreen(page, "bookings", "Book someone in");
  // The day the class is on, where this browser is: the desk shows its own zone's days.
  const zone = await page.evaluate(() => Intl.DateTimeFormat().resolvedOptions().timeZone);
  const date = new Intl.DateTimeFormat("en-CA", { timeZone: zone }).format(
    new Date(klass.startsAt),
  );
  await page.getByLabel("Day", { exact: true }).fill(date);
  const desk = page.getByRole("region", { name: "Front desk" });
  await expect(desk.getByText(klass.name).first()).toBeVisible();
  await expect(desk.getByText(/booked by staff/).first()).toBeVisible();
  const form = desk.getByRole("form", { name: "Book someone in" });
  await choose(form.getByLabel("Class"), new RegExp(klass.name));
  const given = unique("Walk");
  await form.getByLabel(/First name/).fill(given);
  await expect(form.getByLabel(/Paid at the desk/)).toBeChecked();
  await form.getByRole("button", { name: "Book walk-in" }).click();
  await expect(form.getByRole("status")).toHaveText("Booked in.");
  const bookings = await op<{ items: { values: Record<string, unknown> }[] }>(
    page.request,
    "record.list",
    { object: "bookings.booking", filter: { field: "class", op: "eq", value: klass.id } },
  );
  expect(bookings.items.map((b) => b.values)).toEqual([
    expect.objectContaining({ state: "booked", paidOtherwise: true }),
  ]);
  const after = await op<{ values: { taken: number } }>(page.request, "record.get", {
    object: "bookings.class",
    id: klass.id,
  });
  expect(after.values.taken).toBe(1);
  // The class's Bookings tab leads with its list, for staff who may use it (ADR 1000: the list
  // screen and the bookings are sections of one tab).
  await open(page, `/x/bookings.class/${klass.id}`);
  await page.getByRole("tab", { name: "Bookings" }).click();
  await expect(page.getByRole("region", { name: "Class list" })).toContainText(given);
});

// Stage 96 step 7: the desk's class sheet over the week (10589): a booked place cancelled in time
// (12948), its place going to the first on the waitlist, and someone added to a full class's
// waitlist (14695), each the host's answer.
test("the desk cancels a place from a class's sheet, and books someone onto its waitlist", async ({
  page,
}) => {
  test.setTimeout(180_000);
  await setUp(page);
  // In 3 hours (in time to cancel: late from an hour before), one place.
  const klass = await oneOff(page, 3 * HOUR);
  await op(page.request, "record.update", {
    object: "bookings.class",
    id: klass.id,
    values: { places: 1 },
  });
  const person = async (given: string) => {
    const name = unique(given);
    const made = await op<{ id: string }>(page.request, "person.create", { givenName: name });
    return { id: made.id, name };
  };
  const [booked, first, second, added] = await Promise.all([
    person("Booked"),
    person("First"),
    person("Second"),
    person("Added"),
  ]);
  // Each holds a pass: a booking spends a use of it, a place that comes free too.
  for (const who of [booked, first, second, added]) await givePass(page, who.id);
  await op(page.request, "x.bookings.bookFor", { classId: klass.id, personId: booked.id });
  for (const who of [first, second])
    await op(page.request, "x.bookings.bookFor", {
      classId: klass.id,
      personId: who.id,
      waitlist: true,
    });
  const states = async () =>
    Object.fromEntries(
      (
        await op<{ bookings: { person: { id: string } | null; state: string | null }[] }>(
          page.request,
          "x.bookings.classList",
          { classId: klass.id },
        )
      ).bookings.map((b) => [b.person?.id, b.state]),
    );
  expect(await states()).toEqual({
    [booked.id]: "booked",
    [first.id]: "waiting",
    [second.id]: "waiting",
  });

  const coach = unique("Coach ");
  await op(page.request, "record.create", {
    object: "bookings.staffmember",
    values: { name: coach },
  });
  await openScreen(page, "bookings", "Timetable");
  const week = page.getByRole("region", { name: "Timetable" });
  const chip = week.getByRole("button", { name: `Open ${klass.name}` }).first();
  const openSheet = async () => {
    await expect(week.getByRole("button", { name: "Next week" })).toBeVisible();
    // Three hours on may be next week (late on a Sunday).
    if (!(await chip.isVisible())) await week.getByRole("button", { name: "Next week" }).click();
    await chip.click();
    // Its card beside it first (who coaches it), then the class in the panel beside the week.
    await card.getByRole("button", { name: "Open class" }).click();
  };
  const card = page.getByRole("dialog", { name: klass.name, exact: true });
  const sheet = page.getByRole("complementary", { name: klass.name });
  await openSheet();
  await expect(sheet.getByText(first.name)).toBeVisible();
  // Beside the panel the week stays readable at a laptop's width (the owner, 2026-12-18): its title
  // on one line, and nothing on a class cut off.
  const title = week.getByRole("heading", { name: /^Week of/ });
  expect(
    await title.evaluate((h) => h.clientHeight / Number.parseFloat(getComputedStyle(h).lineHeight)),
  ).toBeLessThan(1.5);
  expect(
    await week
      .getByRole("button", { name: /^Open / })
      .locator("span")
      .evaluateAll((all) =>
        all.filter((s) => s.scrollWidth > s.clientWidth + 1).map((s) => s.textContent),
      ),
  ).toEqual([]);
  // The week is still in use beside the panel: a class's coach is changed on its card, and the
  // panel says so.
  await chip.click();
  await card.getByRole("combobox", { name: "Staff member" }).click();
  await page.getByRole("option", { name: coach }).click();
  await expect(sheet).toContainText(coach);
  await card.getByRole("button", { name: "Close" }).click();
  await sheet.getByRole("button", { name: `${booked.name}: move or cancel` }).click();
  await page.getByRole("menuitem", { name: "Cancel place" }).click();
  const ask = page.getByRole("alertdialog", { name: `Cancel ${booked.name}'s place?` });
  await expect(ask).toContainText(`goes to ${first.name}, 1st on the waitlist`);
  await ask.getByRole("button", { name: "Cancel place" }).click();
  await expect(ask).toHaveCount(0);
  // The host gives the place to the first waiting on its minute cron (local dev has no ticks).
  await expect
    .poll(async () => {
      await runMinuteCron(page.request);
      return states();
    })
    .toEqual({ [booked.id]: "cancelled", [first.id]: "booked", [second.id]: "waiting" });

  // Full again, with someone waiting: book someone onto its waitlist.
  await page.reload();
  await openSheet();
  await expect(sheet.getByText(first.name)).toBeVisible();
  await sheet.getByRole("button", { name: "Book someone in" }).click();
  const book = page.getByRole("dialog", { name: `Book someone into ${klass.name}` });
  await book.getByRole("combobox").click();
  await page.getByRole("combobox", { name: "Search customer" }).fill(added.name);
  await page.getByRole("option", { name: new RegExp(added.name) }).click();
  await book.getByRole("button", { name: /to the waitlist/ }).click();
  await expect(book).toHaveCount(0);
  await expect.poll(states).toEqual({
    [booked.id]: "cancelled",
    [first.id]: "booked",
    [second.id]: "waiting",
    [added.id]: "waiting",
  });
});

// Stage 79 step 12 (the owner's decisions of 2026-11-30): a coach (the coach role, nothing else)
// signs in to the admin's small shell and gets their places from the host (`places.mine`), with
// nothing in them that refuses them (U3): no record lists, no Programs builder or bank yet. They
// tick who came on today's class (a second tick is told who was first), book a member into
// another day's class at the desk, and find that member under Members with the basics: what
// they hold and their bookings, and no notes (the member is not one they look after).
test("a coach's day: their places, ticking today's names, booking someone in on another day, and a member's basics", async ({
  page,
  browser,
  baseURL,
}) => {
  test.setTimeout(180_000);
  await setUp(page);
  // A zone where the class is today's whatever time this runs: the host's "today" is its zone's.
  const zone = daytimeZone();
  const klass = await oneOff(page, 30 * 60_000, {}, zone);
  const later = await oneOff(page, 2 * 24 * HOUR, {}, zone);
  const person = await op<{ id: string }>(page.request, "person.create", {
    givenName: unique("Ticked"),
  });
  const name = (await op<{ displayName: string }>(page.request, "person.get", { id: person.id }))
    .displayName;
  const made = await op<{ result: string; bookingId: string }>(page.request, "x.bookings.bookFor", {
    classId: klass.id,
    personId: person.id,
    paidAtDesk: true,
  });
  expect(made.result).toBe("booked");
  const member = await op<{ id: string }>(page.request, "person.create", {
    givenName: unique("Member"),
    phones: [{ number: "0400 111 222", primary: true }],
  });
  const memberName = (
    await op<{ displayName: string }>(page.request, "person.get", { id: member.id })
  ).displayName;
  // With Bookings and Programs both installed (the global setup), an admin gives one Coach, not
  // one per pack (ADR 0990, UI rule U13), described by every pack's part.
  await open(page, "/settings/users");
  await page.getByLabel("Fixed role", { exact: true }).click();
  await expect(page.getByRole("option", { name: "Staff member", exact: true })).toHaveCount(1);
  await page.getByRole("option", { name: "Staff member", exact: true }).click();
  await expect(page.getByText(/^Classes: .* Clients: /)).toBeVisible();
  // Given Programs' spelling of it, the account holds the one coach role.
  const coach = await staffAccount(browser, page, baseURL ?? "", unique("Coach "), {
    packRole: "programs.staffmember",
    timezoneId: zone,
  });
  try {
    const watch = watchRefusals(coach.page);
    await open(coach.page, "/");
    await expect(coach.page.locator('[data-shell="fixed-role"]')).toBeVisible();
    // Its menu is the host's places for it, each once, in slices (stage 86): the fixture's
    // Bookings first, then a slice for each place an installed pack suggests that the product does
    // not hold. On Today its sidebar is the places across; with one slice, Today and that slice's
    // places come first (no links across the top, U29).
    const mine = await op<{
      places: {
        key: string;
        label: string;
        tabs: { label: string; parts: { route: string }[] }[];
      }[];
      landing: string | null;
      slices: { key: string; places: string[] }[];
      across: string[];
    }>(coach.page.request, "places.mine", {});
    expect(mine.slices[0]?.key).toBe("bookings");
    const placed = [mine.landing, ...mine.slices.flatMap((s) => s.places), ...mine.across];
    expect([...placed].sort()).toEqual(mine.places.map((p) => p.key).sort());
    const label = (key: string | null) => mine.places.find((p) => p.key === key)?.label ?? "";
    const sidebar =
      mine.slices.length > 1
        ? mine.across
        : [mine.landing, ...(mine.slices[0]?.places ?? []), ...mine.across];
    await expect(
      coach.page
        .getByLabel("Main navigation")
        .locator('[data-testid^="place-nav-"]')
        .getByRole("link"),
    ).toHaveText(sidebar.map(label));
    const routes = mine.places.flatMap((p) => p.tabs.flatMap((t) => t.parts.map((x) => x.route)));
    // No record list (a small shell has none, ADR 0660). Programs holds only what a coach uses,
    // the bank and the builder (ADR 1001).
    expect(routes.filter((r) => r.startsWith("/x/"))).toEqual([]);
    expect(routes.filter((r) => r.startsWith("/s/programs/")).sort()).toEqual([
      "/s/programs/bank",
      "/s/programs/builder",
    ]);
    const at = (route: string) => {
      for (const place of mine.places) {
        const tab = place.tabs.find((t) => t.parts.some((x) => x.route.startsWith(route)));
        if (tab) return { place: place.key, tab: tab.label };
      }
      throw new Error(`no place holds ${route}`);
    };
    // No search, assistant or notifications in its shell.
    await expect(coach.page.getByTestId("open-palette")).toHaveCount(0);
    await expect(coach.page.getByTestId("open-assistant")).toHaveCount(0);

    // Today's class: tick who came.
    // From the week's timetable: its chip opens the class's list (stage 96 step 7).
    const timetable = at("/s/bookings/timetable");
    await openScreen(coach.page, timetable.place, timetable.tab);
    await coach.page
      .getByRole("region", { name: "Timetable" })
      .getByRole("button", { name: `Open ${klass.name}` })
      .first()
      .click();
    await expect(coach.page).toHaveURL(new RegExp(`/s/bookings/classList\\?record=${klass.id}$`));
    const list = coach.page.getByRole("region", { name: "Class list" });
    // Its own day: the check-in, a box to tick each name (stage 96 step 7, frame 16631).
    const came = list.getByRole("checkbox", { name: `Came: ${name}` });
    await expect(came).not.toBeChecked();
    await came.click();
    await expect(list.getByRole("status")).toHaveText("Ticked: they came.");
    await expect(came).toBeChecked();
    // The same name ticked again: once, and the second is told who was first.
    const again = await op<{ result: string; message: string }>(
      page.request,
      "x.bookings.markAttended",
      { bookingId: made.bookingId },
    );
    expect(again.result).toBe("already");
    expect(again.message).toMatch(/^Already ticked as come by /);

    // Another day's class: the whole timetable, and booking a member in.
    const desk = at("/s/bookings/desk");
    await openScreen(coach.page, desk.place, desk.tab);
    const date = new Intl.DateTimeFormat("en-CA", { timeZone: zone }).format(
      new Date(later.startsAt),
    );
    await coach.page.getByLabel("Day", { exact: true }).fill(date);
    const deskRegion = coach.page.getByRole("region", { name: "Front desk" });
    await expect(deskRegion.getByText(later.name).first()).toBeVisible();
    const form = deskRegion.getByRole("form", { name: "Book someone in" });
    await choose(form.getByLabel("Class"), new RegExp(later.name));
    await form.getByLabel("Find someone on file").fill(memberName);
    await form.getByRole("radio", { name: new RegExp(memberName) }).check();
    await form.getByRole("button", { name: "Book them in" }).click();
    await expect(form.getByRole("status")).toHaveText("Booked in.");

    // Members: find them by name, and their basics: the booking just made, no notes.
    const members = at("/people");
    await openPlace(coach.page, members.place, members.tab);
    await expect(coach.page).toHaveURL(/\/people$/);
    await coach.page.getByLabel("Find someone", { exact: true }).fill(memberName);
    await coach.page.getByTestId("members-found").getByRole("link", { name: memberName }).click();
    await expect(coach.page.getByRole("heading", { level: 1, name: memberName })).toBeVisible();
    await expect(coach.page.getByTestId("basics-bookings")).toContainText(later.name);
    // Their primary phone, to call them about a class (the owner, 2026-12-01).
    await expect(coach.page.getByTestId("basics-phone")).toHaveText("0400 111 222");
    await expect(coach.page.getByRole("heading", { name: "Notes" })).toHaveCount(0);

    // Every page its places do not hold is "not found" for it.
    for (const path of ["/settings", "/dashboards", "/x/bookings.booking", "/orders"]) {
      await coach.page.goto(path);
      await expect(coach.page.getByTestId("not-found"), path).toBeVisible();
    }
    // The class's own page (a notice's link) opens the record screen the host lists for it on a
    // class instead: its Class list, for that class (ADR 0708).
    await coach.page.goto(`/x/bookings.class/${klass.id}`);
    await expect(coach.page).toHaveURL(new RegExp(`/s/bookings/classList\\?record=${klass.id}$`));
    await expect(coach.page.getByRole("region", { name: "Class list" })).toBeVisible();
    await watch.settled();
    expect(watch.refused).toEqual([]);
  } finally {
    await coach.context.close();
  }
});

// Stage 47 (second review of PR #303): the pack-role guard on server functions, through TanStack
// Start's real path. An admin's browser calls `system.ts`'s health read; the coach's own browser
// sends the same request, from its own page, and it is refused by the function middleware
// (`refusesFixedRole`, start.ts) before its handler runs: the health read checks no role, so only
// the guard can refuse it. (The hello workflow, its second, went with stage 68 step 8.)
test("a coach's browser is refused a server function its role does not reach", async ({
  page,
  browser,
  baseURL,
}) => {
  await setUp(page);
  await open(page, "/status");
  type Call = {
    button: string;
    url: string;
    method: string;
    headers: Record<string, string>;
    body: string | null;
  };
  const calls: Call[] = [];
  // Refresh's own call (it also asks for the session, which a coach may, and reruns the shell's
  // loaders, whose operations are POSTs too).
  const theirs: [string, (r: Answer) => Promise<boolean>][] = [
    [
      "Refresh",
      async (r) => r.request().method() === "GET" && /schemaVersion/.test(await r.text()),
    ],
  ];
  for (const [button, mine] of theirs) {
    const [response] = await Promise.all([
      page.waitForResponse(
        async (r) => new URL(r.url()).pathname.startsWith("/_serverFn/") && (await mine(r)),
      ),
      page.getByRole("button", { name: button }).click(),
    ]);
    expect(response.status(), button).toBe(200);
    const request = response.request();
    // What the page itself sets; the coach's browser adds its own cookie, origin and fetch site.
    const headers = Object.fromEntries(
      Object.entries(request.headers()).filter(
        ([name]) =>
          !/^(sec-|cookie$|origin$|referer$|user-agent$|host$|content-length$)/.test(name),
      ),
    );
    calls.push({
      button,
      url: request.url(),
      method: request.method(),
      headers,
      body: request.postData(),
    });
  }
  const replay = (from: Page, call: Call) =>
    from.evaluate(async ({ url, method, headers, body }) => {
      const r = await fetch(url, { method, headers, ...(body === null ? {} : { body }) });
      return await r.text();
    }, call);
  // The same replay from an account with no pack role reads the health: the request is sound.
  const plain = await staffAccount(browser, page, baseURL ?? "", unique("Plain "));
  const coach = await staffAccount(browser, page, baseURL ?? "", unique("Coach "), {
    packRole: "bookings.staffmember",
  });
  try {
    await open(plain.page, "/");
    expect(await replay(plain.page, calls[0] as Call)).toContain("schemaVersion");
    await open(coach.page, "/");
    await expect(coach.page.locator('[data-shell="fixed-role"]')).toBeVisible();
    for (const call of calls) {
      const answer = { text: await replay(coach.page, call) };
      // TanStack Start sends a thrown error as a serialised `Error` (with a 200): the guard's,
      // not the handler's own refusal, and none of the handler's output.
      expect(answer.text, call.button).toContain("$TSR/Error");
      expect(answer.text, call.button).toContain("This account's role does not reach this");
      expect(answer.text, call.button).not.toContain("schemaVersion");
    }
  } finally {
    await plain.context.close();
    await coach.context.close();
  }
});

test("staff link a parent to their child, and the parent books the child a class", async ({
  page,
  browser,
  baseURL,
}) => {
  test.setTimeout(180_000);
  await setUp(page);
  const email = `${unique("parent")}@members.test`.toLowerCase();
  const parent = await op<{ id: string }>(page.request, "person.create", {
    givenName: unique("Parent"),
    emails: [{ email }],
  });
  // The child has no email and no account; their own pass pays for their classes.
  const childName = unique("Kid");
  const child = await op<{ id: string }>(page.request, "person.create", { givenName: childName });
  const pass = await givePass(page, child.id);
  const klass = await oneOff(page, 3 * HOUR);
  const left = async () =>
    (
      await op<{ values: { left: number } }>(page.request, "record.get", {
        object: "memberships.pass",
        id: pass.id,
      })
    ).values.left;

  // At the desk: staff link the parent to the child on the parent's page.
  // With no one linked yet, Family is on the Add line under Details (COS-16).
  await open(page, `/people/${parent.id}`);
  const family = page.getByTestId("family-card");
  await page.getByTestId("add-panels").getByRole("button", { name: "Family" }).click();
  await family.getByRole("button", { name: /Family member/ }).click();
  await page.getByPlaceholder("Search people…").fill(childName);
  await page.getByRole("option", { name: new RegExp(childName) }).click();
  await family.getByRole("button", { name: "Link", exact: true }).click();
  await expect(family.getByRole("link", { name: childName })).toBeVisible();

  try {
    const member = await signInMember(page, browser, baseURL ?? "", email);
    const memberPage = await member.newPage();
    await memberPage.goto(block("bookings-timetable", "Timetable"));
    const timetable = memberPage.getByRole("region", { name: "Timetable" });
    await onItsDay(timetable, klass.startsAt);
    await choose(timetable.getByLabel("Who is it for?"), childName);
    await timetable.getByRole("button", { name: `Book ${klass.name}` }).click();
    await expect(timetable.getByRole("status")).toContainText(
      `Booked for ${childName}: ${klass.name}`,
    );
    // The child's pass paid: the booking is the child's, made by the parent.
    await expect.poll(left).toBe(2);
    const bookings = await op<{ items: { values: Record<string, unknown> }[] }>(
      page.request,
      "record.list",
      { object: "bookings.booking", filter: { field: "class", op: "eq", value: klass.id } },
    );
    expect(bookings.items.map((b) => b.values)).toEqual([
      expect.objectContaining({ state: "booked", person: child.id, madeBy: parent.id }),
    ]);
    // Seen as the child's: Cancel shows for the child, Book for the parent themselves.
    await expect(timetable.getByRole("button", { name: `Cancel ${klass.name}` })).toBeVisible();
    await choose(timetable.getByLabel("Who is it for?"), "Me", { exact: true });
    await expect(timetable.getByRole("button", { name: `Book ${klass.name}` })).toBeVisible();
    // A cancel the parent starts for themselves is not carried over to the child's booking of
    // the same class: switching whom they book for asks again.
    await givePass(page, parent.id);
    await timetable.getByRole("button", { name: `Book ${klass.name}` }).click();
    await expect(timetable.getByRole("status")).toContainText(`Booked: ${klass.name}`);
    await timetable.getByRole("button", { name: `Cancel ${klass.name}` }).click();
    await expect(timetable.getByRole("button", { name: "Confirm cancel" })).toBeVisible();
    await choose(timetable.getByLabel("Who is it for?"), childName);
    await expect(timetable.getByRole("button", { name: `Cancel ${klass.name}` })).toBeVisible();
    await expect(timetable.getByRole("button", { name: "Confirm cancel" })).toHaveCount(0);
    await member.close();
  } finally {
    await op(
      page.request,
      "outbound.setAutoApprove",
      { tag: "fake.signin", enabled: false },
      false,
    );
    await op(page.request, "customer.settings.update", { signup: "invite_only" }, false);
  }
});

// Stage 31a step 8 (ADR 0560): a visitor pays for one class on the drop-in block, on the payments
// gatekeeper's fake provider, and is booked once the payment is verified.
// Issue #258 (ADR 0600): coaches and the front desk are the same people. An admin ticks the desk
// permission for a coach on Settings → Users; the coach, signed in with their own account, books a
// walk-in on the desk screen into a class two days ahead (not today: the desk's reach, not the
// coach role's).
test("an admin gives a coach the desk, and the coach books a walk-in", async ({
  page,
  browser,
  baseURL,
}) => {
  test.setTimeout(120_000);
  await setUp(page);
  const klass = await oneOff(page, 48 * HOUR);
  const origin = new URL(baseURL ?? "").origin;
  const email = `${unique("deskcoach")}@example.com`;
  const password = "coach-password-not-secret";
  // The coach's own browser: signing up there leaves the admin's session alone.
  const coach = await browser.newContext({ baseURL, storageState: { cookies: [], origins: [] } });
  const signUp = await coach.request.post("/api/auth/sign-up/email", {
    data: { name: "Desk Coach", email, password },
    headers: { origin },
  });
  expect(signUp.ok(), await signUp.text()).toBe(true);
  const users = await op<{ items: { id: string }[] }>(page.request, "user.list", {
    filter: { field: "email", op: "eq", value: email },
  });
  const staffMemberId = users.items[0]?.id as string;
  await op(page.request, "user.setPackRole", { id: staffMemberId, role: "bookings.staffmember" });
  const signedIn = await coach.request.post("/api/auth/sign-in/email", {
    data: { email, password },
    headers: { origin },
  });
  expect(signedIn.ok(), await signedIn.text()).toBe(true);
  // Without the desk: the coach books people in (stage 79 step 12) but cancels nobody's booking.
  const someone = await op<{ id: string }>(page.request, "person.create", {
    givenName: unique("Booked"),
  });
  const theirs = await op<{ result: string; bookingId: string }>(
    page.request,
    "x.bookings.bookFor",
    { classId: klass.id, personId: someone.id, paidAtDesk: true },
  );
  const refused = await op<{ code: string }>(
    coach.request,
    "x.bookings.cancelFor",
    { bookingId: theirs.bookingId },
    false,
  );
  expect(refused.code).toBe("forbidden");

  // The admin's one tick, in plain words.
  await open(page, "/settings/users");
  const row = page.getByTestId("user-row").filter({ hasText: email });
  const desk = row.getByLabel(/Front desk: find people; book, cancel and move classes/);
  await expect(desk).not.toBeChecked();
  await desk.click();
  await expect(desk).toBeChecked();
  await expect
    .poll(async () => {
      const listed = await op<{ items: { permissions?: string[] }[] }>(page.request, "user.list", {
        filter: { field: "email", op: "eq", value: email },
      });
      return listed.items[0]?.permissions;
    })
    .toEqual(["bookings:desk"]);

  // The coach books a walk-in two days ahead on the desk, opened from the admin's navigation.
  const screen = await coach.newPage();
  await openScreen(screen, "bookings", "Book someone in");
  const zone = await screen.evaluate(() => Intl.DateTimeFormat().resolvedOptions().timeZone);
  // Exactly "Day": the day's class list ("Today's classes") holds the word too.
  await screen
    .getByLabel("Day", { exact: true })
    .fill(new Intl.DateTimeFormat("en-CA", { timeZone: zone }).format(new Date(klass.startsAt)));
  const front = screen.getByRole("region", { name: "Front desk" });
  await expect(front.getByText(klass.name).first()).toBeVisible();
  const form = front.getByRole("form", { name: "Book someone in" });
  await choose(form.getByLabel("Class"), new RegExp(klass.name));
  await form.getByLabel(/First name/).fill(unique("Walk"));
  await expect(form.getByLabel(/Paid at the desk/)).toBeChecked();
  await form.getByRole("button", { name: "Book walk-in" }).click();
  await expect(form.getByRole("status")).toHaveText("Booked in.");
  const bookings = await op<{ items: { id: string; values: Record<string, unknown> }[] }>(
    page.request,
    "record.list",
    { object: "bookings.booking", filter: { field: "class", op: "eq", value: klass.id } },
  );
  expect(bookings.items.map((b) => b.values)).toEqual(
    expect.arrayContaining([
      expect.objectContaining({ state: "booked", paidOtherwise: true, bookedBy: staffMemberId }),
    ]),
  );
  // With the desk, the coach cancels for someone; still a coach, a tick is today's only.
  expect(
    await op<{ result: string }>(coach.request, "x.bookings.cancelFor", {
      bookingId: theirs.bookingId,
    }),
  ).toMatchObject({ result: "cancelled" });
  const walkIn = bookings.items.find((b) => b.values.bookedBy === staffMemberId);
  const tick = await op<{ result: string; reason?: string }>(
    coach.request,
    "x.bookings.markAttended",
    {
      bookingId: walkIn?.id,
    },
  );
  expect(tick).toMatchObject({ result: "refused", reason: "not_today" });
  await coach.close();
});

test("a visitor pays for a class on the website and is booked", async ({
  page,
  browser,
  baseURL,
}) => {
  await setUp(page);
  const origin = new URL(baseURL ?? "http://localhost").origin;
  await op(page.request, "order.settings.update", { currency: "AUD", returnOrigins: [origin] });
  await op(page.request, "integration.setVendor", { vendor: "payments", enabled: true });
  const connections = await op<{ items: { id: string; vendor: string; status: string }[] }>(
    page.request,
    "connection.list",
    {},
  );
  let payments = connections.items.find(
    (c) => c.vendor === "payments" && c.status === "active",
  )?.id;
  if (!payments) {
    payments = (
      await op<{ connection: { id: string } }>(page.request, "connection.create", {
        vendor: "payments",
        scope: "org",
      })
    ).connection.id;
  }
  await op(page.request, "connection.bindResource", {
    id: payments,
    url: "payments://merchant/fake",
  });
  const klass = await oneOff(page, 5 * HOUR, { dropInPrice: 22 });
  // A visitor: no account, no cookies.
  const visitor = await browser.newContext({ baseURL, storageState: { cookies: [], origins: [] } });
  const visitorPage = await visitor.newPage();
  await visitorPage.goto(
    block("bookings-drop-in", "DropIn", { signedIn: false, returnUrl: `${origin}/blocks` }),
  );
  const list = visitorPage.getByRole("region", { name: "Pay for a class" });
  await list.getByRole("button", { name: `Pay for ${klass.name}` }).click();
  const email = `${unique("visitor").toLowerCase()}@dropin.test`;
  await visitorPage.getByLabel("Your email").fill(email);
  await visitorPage.getByRole("button", { name: "Pay", exact: true }).click();
  await expect(visitorPage.getByRole("heading", { name: /Fake payment page/i })).toBeVisible({
    timeout: 30_000,
  });
  // Held while they pay: the class shows the place taken out.
  const held = await op<{ values: Record<string, unknown> }>(page.request, "record.get", {
    object: "bookings.class",
    id: klass.id,
  });
  expect(held.values).toMatchObject({ held: 1 });
  await visitorPage.getByRole("button", { name: "Pay", exact: true }).click();
  // Once the provider confirms it, the host books them: the place is taken, nothing held.
  await expect
    .poll(
      async () => {
        const bookings = await op<{ items: { values: Record<string, unknown> }[] }>(
          page.request,
          "record.list",
          { object: "bookings.booking", filter: { field: "class", op: "eq", value: klass.id } },
        );
        return bookings.items.map((b) => b.values.state);
      },
      { timeout: 30_000 },
    )
    .toEqual(["booked"]);
  await visitor.close();
});
