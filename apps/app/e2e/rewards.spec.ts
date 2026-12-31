// Bringing a friend, milestones and perks (stage 189, ADRs 2490 to 2493), one test per journey:
//   - an admin says what both get, adds a milestone and a perk in Settings;
//   - a friend opens a member's link signed in to nothing, leaves their details, and staff see them
//     on the member's page; a link nobody sent says so.
// All text is fixture text. No email leaves the host's fake outbox.
import { type APIRequestContext, expect, test } from "@playwright/test";
import { installShipped, open, unique } from "./helpers.ts";
import {
  addFakeResource,
  connectFake,
  connectionId,
  fakeAddress,
  openIntegrations,
  sentMail,
} from "./integration-helpers.ts";
import { monthlyPlan, openPlan } from "./membership-plans.ts";

async function op<T>(request: APIRequestContext, name: string, input: unknown): Promise<T> {
  const response = await request.post(`/api/v1/op/${name}`, {
    data: input,
    headers: { "idempotency-key": crypto.randomUUID() },
  });
  const body = (await response.json()) as { data?: T };
  expect(response.status(), `${name}: ${JSON.stringify(body).slice(0, 300)}`).toBe(200);
  return body.data as T;
}

const OFF = { what: "off", amount: 3000 };
const FRIENDS = {
  on: true,
  member: OFF,
  friend: OFF,
  plans: null,
  stay: { unit: "days", count: 14 },
  joinWithin: 90,
  most: null,
};

test("an admin says what a friend is worth, and adds a milestone and a perk", {
  tag: "@phone",
}, async ({ page }) => {
  await installShipped(page.request, "memberships");
  await op(page.request, "order.settings.update", { currency: "AUD" });
  await op(page.request, "reward.updateSettings", {
    friends: { ...FRIENDS, on: false },
    milestones: [
      { id: "visits-50", unit: "visits", at: 50, shoutOut: true, give: { what: "nothing" } },
    ],
    milestonesOn: false,
    perks: [],
  });
  await open(page, "/settings/rewards");
  await expect(page.getByText("Nothing, until you turn something on or add a perk.")).toBeVisible();
  await page.getByRole("switch", { name: /when a friend joins/ }).click();
  const sees = page.getByRole("complementary", { name: /sees$/ });
  await expect(sees.getByText(/You both get \$30\.00/)).toBeVisible();

  await page.getByRole("switch", { name: /Mark a milestone/ }).click();
  await page.getByRole("button", { name: "Add a milestone" }).click();
  const adding = page.getByRole("form", { name: "Add a milestone" });
  await adding.getByLabel("After").fill("50");
  await adding.getByRole("button", { name: "Add", exact: true }).click();
  await expect(adding.getByText("You have 50 visits already")).toBeVisible();
  await adding.getByLabel("After").fill("100");
  await adding.getByRole("combobox", { name: "What they also get" }).click();
  await page.getByRole("option", { name: "credit" }).click();
  await adding.getByLabel("Amount (AUD)").fill("25");
  await adding.getByRole("button", { name: "Add", exact: true }).click();
  await expect(page.getByText("100 visits", { exact: true }).first()).toBeVisible();

  await page.getByRole("button", { name: "Add a perk" }).click();
  const perk = page.getByRole("dialog");
  await perk.getByLabel("The business").fill("Harbour Physio");
  await perk.getByLabel("What they get").fill("10% off a first visit");
  await perk.getByLabel("Code").fill("KESTREL10");
  await perk.getByRole("button", { name: "Add", exact: true }).click();
  await expect(perk).toBeHidden();
  await expect(sees.getByText("Harbour Physio")).toBeVisible();
  await expect
    .poll(async () => op(page.request, "reward.settings", {}))
    .toMatchObject({
      friends: { on: true },
      milestonesOn: true,
      milestones: [{ at: 50 }, { at: 100, give: { what: "credit", amount: 2500, months: 3 } }],
      perks: [{ name: "Harbour Physio", code: "KESTREL10", months: 0 }],
    });
});

test("a friend leaves their details from a member's link, and staff see them", {
  tag: "@phone",
}, async ({ page, browser, baseURL }) => {
  test.setTimeout(180_000);
  const origin = new URL(baseURL ?? "").origin;
  await installShipped(page.request, "memberships");
  await op(page.request, "order.settings.update", { currency: "AUD", returnOrigins: [origin] });
  await op(page.request, "reward.updateSettings", { friends: FRIENDS });

  // Memberships paid through the pretend provider, and the host's mail going out.
  await op(page.request, "integration.setVendor", { vendor: "payments", enabled: true });
  const { items } = await op<{ items: { id: string; vendor: string; status: string }[] }>(
    page.request,
    "connection.list",
    {},
  );
  const payments =
    items.find((c) => c.vendor === "payments" && c.status === "active")?.id ??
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
  const outbox = fakeAddress("rewards");
  await openIntegrations(page);
  const mail = await connectFake(page, outbox, "org");
  await addFakeResource(page, mail, "Outbox", outbox);
  const emailConnectionId = await connectionId(mail);
  await op(page.request, "customer.settings.update", { signup: "open", emailConnectionId });
  await op(page.request, "outbound.setAutoApprove", { tag: "fake.signin", enabled: true });

  // The member signs in with the code emailed to them, and joins a plan.
  const title = unique("Three a week ");
  await monthlyPlan(page.request, { title, price: 41.5, uses: 3, per: "week", status: "on_sale" });
  const email = `${unique("priya")}@members.test`.toLowerCase();
  const priya = await op<{ id: string }>(page.request, "person.create", {
    displayName: `Priya ${unique("Nair")}`,
    emails: [{ email }],
  });
  const context = () => browser.newContext({ baseURL, storageState: { cookies: [], origins: [] } });
  const member = await context();
  await member.request.post("/api/customer-auth/email-otp/send-verification-otp", {
    data: { email, type: "sign-in" },
    headers: { origin },
  });
  let otp = "";
  await expect
    .poll(
      async () => {
        const sent = (await sentMail(page.request, outbox)).filter((m) => m.to.includes(email));
        otp = /\b(\d{6})\b/.exec(sent.at(-1)?.text ?? "")?.[1] ?? "";
        return otp;
      },
      { timeout: 30_000 },
    )
    .not.toBe("");
  const signedIn = await member.request.post("/api/customer-auth/sign-in/email-otp", {
    data: { email, otp },
    headers: { origin },
  });
  expect(signedIn.status()).toBe(200);
  const memberPage = await member.newPage();
  const plan = await openPlan(memberPage, origin, title);
  await plan.getByRole("button", { name: "Join" }).click();
  await memberPage.getByRole("button", { name: "Pay", exact: true }).click();
  await expect
    .poll(async () => (await op<{ on: boolean }>(member.request, "me.friends", {})).on, {
      timeout: 60_000,
    })
    .toBe(true);
  const { url } = await op<{ url: string }>(member.request, "me.friends.link", {});
  await member.close();

  // The friend, on their own phone, signed in to nothing.
  const other = await context();
  const phone = await other.newPage();
  await phone.setViewportSize({ width: 390, height: 844 });
  await phone.goto(new URL(url).pathname);
  await expect(phone.getByRole("heading", { name: /^Priya invited you to / })).toBeVisible();
  await expect(phone.getByText(/You both get \$30\.00|\$30\.00/).first()).toBeVisible();
  await phone.getByRole("button", { name: "Send it to me" }).click();
  await expect(phone.getByText("Add your first name")).toBeVisible();
  await phone.getByLabel("First name").fill("Tomas");
  await phone.getByLabel("Email").fill(`${unique("tomas")}@friends.test`.toLowerCase());
  await phone.getByRole("button", { name: "Send it to me" }).click();
  await expect(phone.getByRole("heading", { name: "Check your email" })).toBeVisible();
  await phone.goto(`/friend/${"x".repeat(12)}`);
  await expect(
    phone.getByText("This link doesn't work. Ask your friend to send it again."),
  ).toBeVisible();
  await other.close();

  await open(page, `/people/${priya.id}?tab=bookings`);
  const brought = page.getByRole("region", { name: "Friends and rewards" });
  await expect(brought.getByText("Tomas")).toBeVisible();
  await expect(brought.getByText("Used the link")).toBeVisible();
});
