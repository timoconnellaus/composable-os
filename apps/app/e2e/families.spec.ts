// Parents and children (stage 163) end to end, in a real browser against the real host: a gym lets
// parents add their children and asks for a signature first; a member adds their child, signs, joins
// them to a children's plan with their own card and books a class, with nobody from the gym. Then a
// child without a parent's account: staff email a parent the link, and the parent reads and signs on
// the page it opens. The blocks are the ones a client app copies, mounted at `/blocks` (development
// only), signed in as a member by the host's code.
import { type APIRequestContext, type Browser, expect, type Page, test } from "@playwright/test";
import { choose, open, unique } from "./helpers.ts";
import {
  addFakeResource,
  connectFake,
  connectionId,
  fakeAddress,
  openIntegrations,
  sentMail,
} from "./integration-helpers.ts";
import { openPlan } from "./membership-plans.ts";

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
  const body = (await response.json()) as { data?: T; error?: unknown };
  if (ok) expect(response.status(), `${name}: ${JSON.stringify(body).slice(0, 300)}`).toBe(200);
  return (ok ? body.data : body.error) as T;
}

const block = (name: string, component: string, props: Record<string, unknown> = {}) =>
  `/blocks?block=${name}&component=${component}&props=${encodeURIComponent(JSON.stringify(props))}`;

const HOUR = 3_600_000;
const MONTHS =
  "January February March April May June July August September October November December".split(
    " ",
  );

/** A birthday that makes someone `age` today, their last one two months ago. */
function bornYearsAgo(age: number) {
  const day = new Date(Date.now() - 60 * 24 * HOUR);
  return {
    day: Math.min(day.getUTCDate(), 28),
    month: day.getUTCMonth(),
    year: day.getUTCFullYear() - age,
  };
}

/** Bookings and Memberships on, the pretend payment provider bound, and the host's mail going out. */
async function setUp(page: Page, origin: string): Promise<string> {
  for (const id of ["bookings", "memberships"]) {
    await op(page.request, "extension.install", { id, shipped: true }, false);
  }
  await op(page.request, "order.settings.update", { currency: "AUD", returnOrigins: [origin] });
  await op(page.request, "integration.setVendor", { vendor: "payments", enabled: true });
  const { items } = await op<{ items: { id: string; vendor: string; status: string }[] }>(
    page.request,
    "connection.list",
    {},
  );
  const held = items.find((c) => c.vendor === "payments" && c.status === "active")?.id;
  const payments =
    held ??
    (
      await op<{ connection: { id: string } }>(page.request, "connection.create", {
        vendor: "payments",
        scope: "org",
      })
    ).connection.id;
  await op(page.request, "connection.bindResource", {
    id: payments,
    url: "payments://merchant/fake",
  });
  const outbox = fakeAddress("families");
  await openIntegrations(page);
  const mail = await connectFake(page, outbox, "org");
  await addFakeResource(page, mail, "Outbox", outbox);
  const emailConnectionId = await connectionId(mail);
  await op(page.request, "customer.settings.update", { signup: "open", emailConnectionId });
  // The host's own emails to families go out from there too.
  await op(page.request, "notification.updateDeliverySettings", { email: emailConnectionId });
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
  return outbox;
}

/** What the last mail to `email` holds of `found`. */
async function mailed(page: Page, outbox: string, email: string, found: RegExp): Promise<string> {
  let hit = "";
  await expect
    .poll(
      async () => {
        const mail = (await sentMail(page.request, outbox)).filter((m) => m.to.includes(email));
        hit = found.exec(mail.at(-1)?.text ?? "")?.[1] ?? "";
        return hit;
      },
      { timeout: 30_000 },
    )
    .not.toBe("");
  return hit;
}

async function signInMember(
  page: Page,
  browser: Browser,
  origin: string,
  outbox: string,
  email: string,
) {
  const member = await browser.newContext({
    baseURL: origin,
    storageState: { cookies: [], origins: [] },
  });
  await member.request.post("/api/customer-auth/email-otp/send-verification-otp", {
    data: { email, type: "sign-in" },
    headers: { origin },
  });
  const otp = await mailed(page, outbox, email, /\b(\d{6})\b/);
  const signedIn = await member.request.post("/api/customer-auth/sign-in/email-otp", {
    data: { email, otp },
    headers: { origin },
  });
  expect(signedIn.status(), await signedIn.text()).toBe(200);
  return member;
}

test("a parent adds their child, signs, joins them and books, and another parent signs by link", async ({
  page,
  browser,
  baseURL,
}) => {
  test.setTimeout(300_000);
  const origin = new URL(baseURL ?? "").origin;
  const outbox = await setUp(page, origin);

  // What the gym allows is a choice of its own, in its settings.
  await open(page, "/settings/ages");
  const adding = page.getByRole("switch", { name: /Parents can add/ });
  const signs = page.getByRole("switch", { name: /signs before a child joins/ });
  if (!(await adding.isChecked())) await adding.click();
  await expect(adding).toBeChecked();
  await expect(page.getByText(/Ask a lawyer before you turn this on/)).toBeVisible();
  await signs.click();
  await expect(signs).toBeChecked();
  await expect
    .poll(async () => await op(page.request, "ages.settings", {}))
    .toMatchObject({ parentsAdd: true, parentSigns: true });

  // A children's plan and a children's class.
  const title = unique("Junior ");
  const ages = { agesFrom: 6, agesTo: 12, agesIn: "years" };
  const plan = await op<{ id: string }>(page.request, "record.create", {
    object: "memberships.plan",
    values: { title, covers: ["classes"], status: "on_sale", ...ages },
  });
  await op(page.request, "record.create", {
    object: "memberships.price",
    values: { plan: plan.id, amount: 24, unit: "week", count: 1 },
  });
  const className = unique("Movers ");
  const classType = await op<{ id: string }>(page.request, "record.create", {
    object: "bookings.classtype",
    values: { name: className, ...ages },
  });
  const starts = Date.now() + 3 * HOUR;
  const klass = await op<{ id: string }>(page.request, "record.create", {
    object: "bookings.class",
    values: {
      classType: classType.id,
      startsAt: new Date(starts).toISOString(),
      endsAt: new Date(starts + HOUR).toISOString(),
      timezone: "UTC",
      places: 6,
    },
  });

  const email = `${unique("parent")}@members.test`.toLowerCase();
  const parent = await op<{ id: string }>(page.request, "person.create", {
    givenName: "Priya",
    familyName: unique("Nair"),
    emails: [{ email }],
  });
  const child = unique("Leo");
  try {
    const member = await signInMember(page, browser, origin, outbox, email);
    const tab = await member.newPage();
    await tab.goto(
      block("web-account", "MyAccount", { signIn: "customer", returnUrl: `${origin}/blocks` }),
    );
    // The child is added from the parent's own account.
    await tab.getByRole("button", { name: "Add a child" }).click();
    const form = tab.getByRole("form", { name: "Add a child" });
    await form.getByLabel("First name").fill(child);
    await form.getByLabel("Last name").fill("Nair");
    const born = bornYearsAgo(9);
    await choose(form.getByLabel("Day", { exact: true }), String(born.day), { exact: true });
    await choose(form.getByLabel("Month", { exact: true }), MONTHS[born.month] ?? "");
    await choose(form.getByLabel("Year", { exact: true }), String(born.year));
    await form.getByLabel(/Anything we should know/).fill("Shy with new people.");
    await form.getByRole("button", { name: "Add them" }).click();
    await expect(tab.getByText(`${child} is on your account.`)).toBeVisible();

    // A parent or guardian signs first, and says what they are to the child.
    await tab.getByRole("button", { name: `Sign for ${child}` }).click();
    const signing = tab.getByRole("form", { name: `Sign for ${child}` });
    await signing.getByLabel("Your full name").fill("Priya Nair");
    await signing.getByRole("button", { name: `Sign for ${child}` }).click();
    await expect(signing.getByRole("alert")).toContainText(`Choose what you are to ${child}`);
    await signing.getByText("Mother", { exact: true }).click();
    await signing.getByRole("button", { name: `Sign for ${child}` }).click();
    await expect(tab.getByText(`Signed. ${child} can join and book.`)).toBeVisible();

    // The child is joined to the children's plan, on the parent's card.
    const shown = await openPlan(tab, origin, title);
    await choose(shown.getByLabel("Who is it for?"), child);
    await shown.getByRole("button", { name: `Join ${child}` }).click();
    await expect(tab.getByRole("heading", { name: /Fake payment page/i })).toBeVisible({
      timeout: 30_000,
    });
    await tab.getByRole("button", { name: "Pay", exact: true }).click();
    const kids = async () =>
      (
        await op<{
          children: {
            personId: string;
            plans: { title: string; state: string; yours: boolean; price: unknown }[];
          }[];
        }>(member.request, "me.family.view", {})
      ).children;
    await expect
      .poll(async () => (await kids())[0]?.plans, { timeout: 30_000 })
      .toEqual([expect.objectContaining({ title, state: "on", yours: true })]);

    // And booked into a class with it.
    await tab.goto(block("bookings-timetable", "Timetable"));
    const timetable = tab.getByRole("region", { name: "Timetable" });
    await choose(timetable.getByLabel("Who is it for?"), child);
    // The timetable opens on today, and late in the evening the class is tomorrow's.
    const on = new Date(starts);
    const day = timetable.getByRole("radio", {
      name: `${on.toLocaleDateString("en-GB", { weekday: "short", timeZone: "UTC" })} ${on.getUTCDate()} `,
    });
    if (!(await day.isChecked())) await day.click();
    await timetable.getByRole("button", { name: `Book ${className}` }).click();
    await expect(timetable.getByRole("status")).toContainText(
      `Booked for ${child} Nair: ${className}`,
    );
    const leo = (await kids())[0]?.personId ?? "";
    const bookings = await op<{ items: { values: Record<string, unknown> }[] }>(
      page.request,
      "record.list",
      { object: "bookings.booking", filter: { field: "class", op: "eq", value: klass.id } },
    );
    expect(bookings.items.map((b) => b.values)).toEqual([
      expect.objectContaining({ state: "booked", person: leo, madeBy: parent.id }),
    ]);
    await member.close();

    // Staff read what the parent wrote, and who signed, on the child's page.
    await open(page, `/people/${leo}`);
    const card = page.getByTestId("family-card");
    await expect(card.getByText("Priya Nair (mother) signed in their account")).toBeVisible();
    await expect(card.getByText("Shy with new people.")).toBeVisible();

    // A child whose parent has no account here: staff email them the link to sign.
    const teen = unique("Ava");
    const ava = await op<{ id: string }>(page.request, "person.create", {
      givenName: teen,
      familyName: "Nair",
    });
    const avaBorn = bornYearsAgo(15);
    await op(page.request, "person.birthDate.set", {
      personId: ava.id,
      birthDate: [avaBorn.year, avaBorn.month + 1, avaBorn.day]
        .map((n) => String(n).padStart(2, "0"))
        .join("-"),
    });
    await open(page, `/people/${ava.id}`);
    await expect(card.getByText(/hasn't signed yet/)).toBeVisible();
    await card.getByRole("button", { name: "Email them a link" }).click();
    const guardian = `${unique("sam")}@members.test`.toLowerCase();
    await card.getByLabel("Parent or guardian").fill("Sam Nair");
    await card.getByLabel("Their email").fill(guardian);
    await card.getByRole("button", { name: "Send", exact: true }).click();
    await expect(card.getByText("Waiting for Sam Nair to sign.")).toBeVisible();
    const link = await mailed(page, outbox, guardian, /(\/sign\/\S+)/);

    const visitor = await browser.newContext({
      baseURL,
      storageState: { cookies: [], origins: [] },
    });
    const read = await visitor.newPage();
    // A wrong token opens nothing.
    await read.goto(link.replace(/token=.*/, "token=wrong"));
    await expect(read.getByTestId("document-invalid")).toBeVisible();
    await read.goto(link);
    await expect(read.getByRole("heading", { name: `Sign for ${teen}` })).toBeVisible();
    await read.getByText("Guardian", { exact: true }).click();
    await read.getByLabel("Your full name").fill("Sam Nair");
    await read.getByRole("button", { name: `Sign for ${teen}` }).click();
    await expect(read.getByRole("heading", { name: `Signed for ${teen}` })).toBeVisible();
    // Ava has no email address, so nobody is said to have told her.
    await expect(read.getByText(`${teen} can join and book now. Let them know.`)).toBeVisible();
    await visitor.close();
    await open(page, `/people/${ava.id}`);
    await expect(card.getByText("Sam Nair (guardian) signed by the emailed link")).toBeVisible();
  } finally {
    await op(page.request, "ages.updateSettings", { parentsAdd: false, parentSigns: false }, false);
    await op(page.request, "record.delete", { object: "memberships.plan", id: plan.id }, false);
    await op(
      page.request,
      "outbound.setAutoApprove",
      { tag: "fake.signin", enabled: false },
      false,
    );
    await op(page.request, "customer.settings.update", { signup: "invite_only" }, false);
  }
});
