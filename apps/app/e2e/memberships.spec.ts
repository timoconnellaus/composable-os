// Stage 32b end to end, one test per journey: a member subscribes to a membership on the payments
// gatekeeper's fake provider and sees their classes left; a member buys a class pack and sees it;
// the intro offer is refused the second time; staff put a plan with two prices on sale and a member
// joins on its 12 month one; a member upgrades their plan on the web and holds the new plan once the
// provider confirms; staff pause a membership from its
// subscription's page; a member pauses their own and comes back early; a member reads an offer staff
// made, and joins at the student price once staff have seen their card. The blocks are the
// pack's own web blocks, mounted
// where they sit (`/blocks`, development only), calling the host's HTTP surface from the browser
// as a client app would. In local dev Memberships and Programs are the org's own extensions
// (scripts/dev-setup.mjs).
import {
  type APIRequestContext,
  type Browser,
  type BrowserContext,
  expect,
  type Page,
  test,
} from "@playwright/test";
import { choose, open, unique } from "./helpers.ts";
import {
  addFakeResource,
  connectFake,
  connectionId,
  fakeAddress,
  openIntegrations,
  sentMail,
} from "./integration-helpers.ts";
import { monthlyPlan, openPlan } from "./membership-plans.ts";
import { byName } from "./names.ts";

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

/** Both packs on, the orders' currency and the payments fake bound. */
async function setUp(page: Page, baseURL: string): Promise<void> {
  for (const id of ["bookings", "memberships"]) {
    await op(page.request, "extension.install", { id, shipped: true }, false);
  }
  const origin = new URL(baseURL).origin;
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
}

/** A member signed in by an emailed code, in a browser context of their own. */
async function signInMember(
  page: Page,
  browser: Browser,
  baseURL: string,
): Promise<BrowserContext> {
  const origin = new URL(baseURL).origin;
  const outbox = fakeAddress("members");
  await openIntegrations(page);
  const connection = await connectFake(page, outbox, "org");
  await addFakeResource(page, connection, "Outbox", outbox);
  await op(page.request, "customer.settings.update", {
    signup: "open",
    emailConnectionId: await connectionId(connection),
  });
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
  const email = `${unique("member")}@members.test`.toLowerCase();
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

async function resetSignUp(page: Page): Promise<void> {
  await op(page.request, "outbound.setAutoApprove", { tag: "fake.signin", enabled: false }, false);
  await op(page.request, "customer.settings.update", { signup: "invite_only" }, false);
}

/** Buys a pass type on the passes block and pays on the fake provider's page. */
async function buyPass(memberPage: Page, origin: string, title: string) {
  await memberPage.goto(
    block("memberships-passes", "Passes", { returnUrl: `${origin}/blocks`, signedIn: true }),
  );
  const card = memberPage.getByRole("region", { name: "Passes" }).locator("[data-slot=card]", {
    hasText: title,
  });
  await card.getByRole("button", { name: "Buy" }).click();
  return card;
}

test("a member subscribes to a membership on the fake provider and sees their classes left", async ({
  page,
  browser,
  baseURL,
}) => {
  test.setTimeout(300_000);
  const origin = new URL(baseURL ?? "").origin;
  await setUp(page, baseURL ?? "");
  const title = unique("Three a week ");
  await monthlyPlan(page.request, {
    title,
    price: 45,
    uses: 3,
    per: "week",
    trialDays: 7,
    status: "on_sale",
  });
  try {
    const member = await signInMember(page, browser, baseURL ?? "");
    const memberPage = await member.newPage();
    const plan = await openPlan(memberPage, origin, title);
    await expect(plan).toContainText("$45 a month");
    await plan.getByRole("button", { name: "Start your 7-day free trial" }).click();
    await expect(memberPage.getByRole("heading", { name: /Fake payment page/i })).toBeVisible({
      timeout: 30_000,
    });
    await memberPage.getByRole("button", { name: "Pay", exact: true }).click();

    // Once the provider confirms, the host has granted the membership: 3 classes this week.
    await expect
      .poll(
        async () => {
          await memberPage.goto(
            block("memberships-mine", "MyMemberships", { returnUrl: `${origin}/blocks` }),
          );
          return memberPage
            .getByRole("region", { name: "Memberships and passes" })
            .getByTestId("holding-left")
            .first()
            .textContent({ timeout: 10_000 })
            .catch(() => null);
        },
        { timeout: 60_000 },
      )
      .toBe("3 of 3 left this week");
    const mine = memberPage.getByRole("region", { name: "Memberships and passes" });
    await expect(mine.getByText(title).first()).toBeVisible();
    await expect(mine.getByTestId("subscription-status").first()).toContainText("Free until");
    await member.close();

    // Staff see the member among those on trial.
    await open(page, "/subscriptions?view=trials");
    await expect(page.getByRole("link", { name: title })).toBeVisible();
  } finally {
    await resetSignUp(page);
  }
});

test("a member buys a class pack and sees what it gives", async ({ page, browser, baseURL }) => {
  test.setTimeout(300_000);
  const origin = new URL(baseURL ?? "").origin;
  await setUp(page, baseURL ?? "");
  const title = unique("Five classes ");
  await op(page.request, "record.create", {
    object: "memberships.passtype",
    values: { title, price: 100, uses: 5, validDays: 60, status: "on_sale" },
  });
  try {
    const member = await signInMember(page, browser, baseURL ?? "");
    const memberPage = await member.newPage();
    await buyPass(memberPage, origin, title);
    await expect(memberPage.getByRole("heading", { name: /Fake payment page/i })).toBeVisible({
      timeout: 30_000,
    });
    await memberPage.getByRole("button", { name: "Pay", exact: true }).click();
    await expect
      .poll(
        async () => {
          await memberPage.goto(
            block("memberships-mine", "MyMemberships", { returnUrl: `${origin}/blocks` }),
          );
          return memberPage
            .getByRole("region", { name: "Memberships and passes" })
            .locator("[data-kind=pass]", { hasText: title })
            .getByTestId("holding-left")
            .textContent({ timeout: 10_000 })
            .catch(() => null);
        },
        { timeout: 60_000 },
      )
      .toBe("5 of 5 left");
    await expect(
      memberPage
        .getByRole("region", { name: "Memberships and passes" })
        .getByText(/^Use by /)
        .first(),
    ).toBeVisible();
    await member.close();
  } finally {
    await resetSignUp(page);
  }
});

test("the intro offer is one per person: refused the second time", async ({
  page,
  browser,
  baseURL,
}) => {
  test.setTimeout(300_000);
  const origin = new URL(baseURL ?? "").origin;
  await setUp(page, baseURL ?? "");
  const title = unique("Intro week ");
  await op(page.request, "record.create", {
    object: "memberships.passtype",
    values: { title, price: 20, uses: 3, validDays: 7, onePerPerson: true, status: "on_sale" },
  });
  try {
    const member = await signInMember(page, browser, baseURL ?? "");
    const memberPage = await member.newPage();
    await buyPass(memberPage, origin, title);
    await expect(memberPage.getByRole("heading", { name: /Fake payment page/i })).toBeVisible({
      timeout: 30_000,
    });
    await memberPage.getByRole("button", { name: "Pay", exact: true }).click();
    await expect
      .poll(
        async () =>
          (
            await op<{ holdings: { title: string | null }[] }>(
              member.request,
              "x.memberships.mine",
              {},
            )
          ).holdings.some((h) => h.title === title),
        { timeout: 60_000 },
      )
      .toBe(true);

    // The second time, the host refuses it, and the block says why.
    const card = await buyPass(memberPage, origin, title);
    await expect(card.getByRole("alert")).toContainText("you have had yours");
    await member.close();
  } finally {
    await resetSignUp(page);
  }
});

/** A member subscribed to `title`'s plan (no trial) and paid on the fake provider's page. */
async function joined(memberPage: Page, origin: string, title: string) {
  const plan = await openPlan(memberPage, origin, title);
  await plan.getByRole("button", { name: "Join" }).click();
  await paid(memberPage, title);
}

/** Pays on the fake provider's page; the subscription to `title` is active once it says so. */
async function paid(memberPage: Page, title: string) {
  await expect(memberPage.getByRole("heading", { name: /Fake payment page/i })).toBeVisible({
    timeout: 30_000,
  });
  await memberPage.getByRole("button", { name: "Pay", exact: true }).click();
  await expect
    .poll(
      async () =>
        (
          await op<{ items: { planTitle: string; state: string }[] }>(
            memberPage.request,
            "subscription.list",
            {},
          )
        ).items.find((s) => s.planTitle === title)?.state ?? null,
      { timeout: 60_000 },
    )
    .toBe("active");
}

test("staff put a plan with two prices on sale and a member joins on its 12 month one", async ({
  page,
  browser,
  baseURL,
}) => {
  test.setTimeout(300_000);
  const origin = new URL(baseURL ?? "").origin;
  await setUp(page, baseURL ?? "");
  const title = unique("Full Gym ");
  await open(page, "/s/memberships/plans");
  await page.getByRole("button", { name: "New plan" }).click();
  await page.getByLabel("Name").fill(title);
  await page.getByLabel("Price 1", { exact: true }).fill("64");
  await expect(page.getByText("Shown as $32 a week")).toBeVisible();
  // Every 2 weeks, as the first, on a 12 month contract: what a second price starts as.
  await page.getByRole("button", { name: "Add another price" }).click();
  await page.getByLabel("Price 2", { exact: true }).fill("54");
  await expect(byName(page, "part:memberships.plan.preview")).toContainText("12 months");
  await page.getByRole("button", { name: "Put on sale" }).click();
  await expect(page.getByRole("status")).toContainText(`${title.trim()} is on sale`);
  try {
    const member = await signInMember(page, browser, baseURL ?? "");
    const memberPage = await member.newPage();
    const plan = await openPlan(memberPage, origin, title);
    await plan.getByRole("radio", { name: /12 months/ }).click();
    await expect(plan).toContainText("$54 every 2 weeks");
    await expect(byName(plan, "part:memberships.plan.today")).toHaveText("$54.00 today");
    await plan.getByRole("button", { name: "Join" }).click();
    await paid(memberPage, title);
    // What they agreed to is on their membership: how it is paid, and to when.
    await memberPage.goto(
      block("memberships-mine", "MyMemberships", { returnUrl: `${origin}/blocks` }),
    );
    await expect(byName(memberPage, "part:memberships.subscription.agreed")).toContainText(
      "Contract to",
    );
    await member.close();
  } finally {
    await resetSignUp(page);
  }
});

// Stage 170 (ADRs 2300 to 2302): an offer from the offer editor, and a price that needs proof.
test("a member reads an offer staff made, and joins at the student price once staff have seen their card", async ({
  page,
  browser,
  baseURL,
}) => {
  test.setTimeout(300_000);
  const origin = new URL(baseURL ?? "").origin;
  await setUp(page, baseURL ?? "");
  await op(page.request, "extension.install", { id: "offers", shipped: true }, false);
  const title = unique("Unlimited ");
  const kind = unique("Student ").trim();
  const { id: kindId } = await op<{ id: string }>(page.request, "proof.kind.save", {
    name: kind,
    ask: "Your student card, with this year on it",
    months: 12,
  });
  const { planId } = await op<{ planId: string }>(page.request, "x.memberships.savePlan", {
    title,
    status: "on_sale",
    prices: [
      { amount: 50, unit: "week", count: 1 },
      {
        amount: 38,
        unit: "week",
        count: 1,
        whoCan: ["proof"],
        whoProofs: [kindId],
        whoAfter: 0,
      },
    ],
  });

  const offer = unique("Half price start ").trim();
  await open(page, "/s/offers/offers");
  await page.getByRole("button", { name: "New offer" }).click();
  await page.getByLabel("Name").fill(offer);
  await page.getByLabel("Percentage off").fill("50");
  await page.getByRole("button", { name: "Put it on sale" }).click();
  await expect(page.getByRole("status")).toContainText(`${offer} is on sale`);

  try {
    const member = await signInMember(page, browser, baseURL ?? "");
    const memberPage = await member.newPage();
    // New here, so the first payment is half, and what follows is said beside it.
    let plan = await openPlan(memberPage, origin, title);
    await expect(plan).toContainText("then $50");
    await expect(byName(plan, "part:memberships.plan.today")).toHaveText("$25.00 today");

    // The student price is not theirs until staff have seen the card.
    await plan.getByRole("radio", { name: /\$38/ }).click();
    await plan.getByRole("button", { name: "Show us your card" }).click();
    await memberPage.getByRole("button", { name: "Ask us to check it" }).click();
    await expect(memberPage.getByText("We'll check it today")).toBeVisible();

    await open(page, "/proofs");
    const card = page.getByRole("listitem").filter({ hasText: kind });
    await card.getByRole("button", { name: "Yes" }).click();
    await expect(card).toHaveCount(0);

    plan = await openPlan(memberPage, origin, title);
    await plan.getByRole("radio", { name: /\$38/ }).click();
    await expect(byName(plan, "part:memberships.plan.today")).toHaveText("$38.00 today");
    await plan.getByRole("button", { name: "Join" }).click();
    await paid(memberPage, title);
    await member.close();
  } finally {
    await resetSignUp(page);
    await op(page.request, "record.update", {
      object: "memberships.plan",
      id: planId,
      values: { status: "retired" },
    });
  }
});

test("a member upgrades their plan on the web and holds the new plan once the provider confirms", async ({
  page,
  browser,
  baseURL,
}) => {
  test.setTimeout(300_000);
  const origin = new URL(baseURL ?? "").origin;
  await setUp(page, baseURL ?? "");
  const three = unique("Three a week ");
  const unlimited = unique("Unlimited ");
  await monthlyPlan(page.request, {
    title: three,
    price: 30,
    uses: 3,
    per: "week",
    status: "on_sale",
  });
  await monthlyPlan(page.request, { title: unlimited, price: 70, per: "week", status: "on_sale" });
  try {
    const member = await signInMember(page, browser, baseURL ?? "");
    const memberPage = await member.newPage();
    await joined(memberPage, origin, three);
    await memberPage.goto(
      block("memberships-mine", "MyMemberships", { returnUrl: `${origin}/blocks` }),
    );
    const mine = memberPage.getByRole("region", { name: "Memberships and passes" });
    await mine.getByRole("button", { name: "Change plan" }).first().click();
    await choose(mine.getByLabel("Move to"), new RegExp(unlimited));
    await mine.getByRole("button", { name: "Change plan" }).first().click();
    await expect(mine.getByRole("status")).toContainText("charged to your card");
    // The provider charged the rest of the month: the host gives the member the new plan.
    await expect
      .poll(
        async () => {
          await memberPage.reload();
          return mine
            .locator("[data-kind=membership]", { hasText: unlimited })
            .getByTestId("holding-left")
            .textContent({ timeout: 10_000 })
            .catch(() => null);
        },
        { timeout: 60_000 },
      )
      .toBe("Unlimited");
    await member.close();
  } finally {
    await resetSignUp(page);
  }
});

test("staff pause a membership from its subscription's page", async ({
  page,
  browser,
  baseURL,
}) => {
  test.setTimeout(300_000);
  const origin = new URL(baseURL ?? "").origin;
  await setUp(page, baseURL ?? "");
  const title = unique("Pausable ");
  await monthlyPlan(page.request, {
    title,
    price: 30,
    uses: 3,
    per: "week",
    pauseMinDays: 7,
    pauseMaxDays: 60,
    status: "on_sale",
  });
  try {
    const member = await signInMember(page, browser, baseURL ?? "");
    const memberPage = await member.newPage();
    await joined(memberPage, origin, title);
    const subs = await op<{ items: { id: string; planTitle: string }[] }>(
      memberPage.request,
      "subscription.list",
      {},
    );
    const id = subs.items.find((s) => s.planTitle === title)?.id ?? "";
    await member.close();

    await open(page, `/subscriptions/${id}`);
    await page.getByRole("button", { name: "Pause" }).click();
    const until = new Date(Date.now() + 14 * 86_400_000).toISOString().slice(0, 10);
    const dialog = page.getByRole("dialog");
    await dialog.getByLabel("Back on").fill(until);
    await expect(dialog.getByText("Then taken")).toBeVisible();
    await dialog.getByLabel("Reason").fill("Injury");
    await dialog.getByRole("button", { name: "Pause" }).click();
    await expect
      .poll(
        async () => {
          await page.reload();
          return page.getByTestId("subscription-state").textContent();
        },
        { timeout: 60_000 },
      )
      .toContain("Paused");
    await expect(page.getByRole("button", { name: "End the pause now" })).toBeVisible();
  } finally {
    await resetSignUp(page);
  }
});

test("a member pauses their own membership for 3 weeks, and comes back early", async ({
  page,
  browser,
  baseURL,
}) => {
  test.setTimeout(300_000);
  const origin = new URL(baseURL ?? "").origin;
  await setUp(page, baseURL ?? "");
  const title = unique("Away ");
  await monthlyPlan(page.request, {
    title,
    price: 64,
    pauseWho: "members",
    pauseUnit: "weeks",
    pauseMin: 1,
    pauseMax: 8,
    pauseMost: 8,
    pauseFee: "week",
    pauseFeeAmount: 5,
    status: "on_sale",
  });
  try {
    const member = await signInMember(page, browser, baseURL ?? "");
    const memberPage = await member.newPage();
    await joined(memberPage, origin, title);
    const card = memberPage
      .getByRole("region", { name: "Memberships and passes" })
      .locator("[data-slot=card]", { hasText: title })
      .filter({ has: memberPage.getByTestId("subscription-status") });
    const mine = block("memberships-mine", "MyMemberships", { returnUrl: `${origin}/blocks` });
    /** Opens their memberships until the card has a button: the provider's word takes a moment. */
    const button = async (name: string) => {
      const found = card.getByRole("button", { name });
      await expect(async () => {
        await memberPage.goto(mine);
        await expect(found).toBeVisible({ timeout: 10_000 });
      }).toPass({ timeout: 60_000 });
      return found;
    };
    await (await button("Pause membership")).click();
    const main = memberPage.locator("body");
    for (let press = 0; press < 2; press += 1) {
      await main.getByRole("button", { name: "Longer" }).click();
    }
    // What it means, before the button: three weeks at $5.00.
    await expect(main).toContainText("$5.00 a week, 3 weeks");
    await expect(main).toContainText("$15.00");
    await expect(main).toContainText("5 of 8 weeks left this year after this.");
    await main
      .getByRole("button", { name: /^Pause/ })
      .last()
      .click();
    await (await button("Come back early")).click();
    await expect(main).toContainText("To pay today");
    await main.getByRole("button", { name: "Come back today" }).click();
    await button("Pause membership");
    await member.close();
  } finally {
    await resetSignUp(page);
  }
});

test("staff set a plan's class hours as times, up to the end of the day", async ({ page }) => {
  for (const id of ["bookings", "memberships"]) {
    await op(page.request, "extension.install", { id, shipped: true }, false);
  }
  const plan = await op<{ id: string }>(page.request, "record.create", {
    object: "memberships.plan",
    values: { title: unique("Off-peak "), untilMinute: 1440 },
  });
  // An end of the day already set reads as one, never as 12 am or 1440 (U14).
  await open(page, `/x/memberships.plan/${plan.id}`);
  const details = page.getByTestId("record-fields");
  await expect(details.locator('[data-field="untilMinute"]')).toHaveText("End of day");
  await details.getByRole("button", { name: "Edit Details" }).click();
  await expect(page.getByLabel("End of day")).toBeChecked();
  await page.locator("#f-fromMinute").fill("07:30");
  // 00:00 as an upper bound is the end of the day, never a bound no class starts before.
  await page.getByLabel("End of day").click();
  await page.locator("#f-untilMinute").fill("00:00");
  await expect(page.getByLabel("End of day")).toBeChecked();
  await page.getByRole("button", { name: "Save" }).click();
  await expect(details.locator('[data-field="fromMinute"]')).toHaveText(/7:30\sam/);
  const saved = await op<{ values: Record<string, unknown> }>(page.request, "record.get", {
    object: "memberships.plan",
    id: plan.id,
  });
  expect(saved.values).toMatchObject({ fromMinute: 450, untilMinute: 1440 });
  // History says it in the same words.
  await open(page, `/x/memberships.plan/${plan.id}?tab=history`);
  await expect(page.getByRole("list", { name: "Change history" })).toContainText(/7:30\sam/);
});
