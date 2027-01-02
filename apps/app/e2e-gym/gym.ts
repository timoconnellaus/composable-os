// What every day shares: the demo gym's people, its staff, and a member on the web and in the app.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import {
  type APIRequestContext,
  type Browser,
  test as base,
  expect,
  type Page,
} from "@playwright/test";
import { sentMail } from "../e2e/integration-helpers.ts";
import { PHONE_PORT } from "../playwright.gym.config.ts";

export const PHONE_URL = `http://localhost:${PHONE_PORT}/`;
export const AUTH = join(import.meta.dirname, ".auth");
export interface Gym {
  /** The pretend mailbox everything the gym sends by email lands in. */
  outbox: string;
}
export const gym = (): Gym => JSON.parse(readFileSync(join(AUTH, "gym.json"), "utf8")) as Gym;

/** One operation, by whoever `request` is signed in as. Used to read, and to set a day's scene. */
export async function op<T>(
  request: APIRequestContext,
  name: string,
  input: unknown = {},
): Promise<T> {
  const response = await request.post(`/api/v1/op/${name}`, {
    data: input,
    headers: { "idempotency-key": crypto.randomUUID() },
  });
  const body = (await response.json()) as { data?: T };
  expect(response.status(), `${name}: ${JSON.stringify(body).slice(0, 400)}`).toBe(200);
  return body.data as T;
}

/** What the last email to `email` holds of `found`, which a code or a link is in. */
export async function mailed(
  request: APIRequestContext,
  email: string,
  found: RegExp,
  after = 0,
): Promise<string> {
  const { outbox } = gym();
  let hit = "";
  await expect
    .poll(
      async () => {
        const mail = (await sentMail(request, outbox)).filter((m) => m.to.includes(email));
        hit = (mail.length > after && found.exec(mail.at(-1)?.text ?? "")?.[1]) || "";
        return hit;
      },
      { timeout: 30_000, message: `an email to ${email} with ${found}` },
    )
    .not.toBe("");
  return hit;
}

const mailCount = async (request: APIRequestContext, email: string) =>
  (await sentMail(request, gym().outbox)).filter((m) => m.to.includes(email)).length;

/** One web block as a member sees it on the gym's website (`/blocks`, development only). */
export const block = (name: string, component: string, props: Record<string, unknown> = {}) =>
  `/blocks?block=${name}&component=${component}&props=${encodeURIComponent(JSON.stringify(props))}`;

/** The phones opened in the test running now, for what a failed one showed. */
const apps: Page[] = [];

/** The phone app, opened signed out. */
export async function openApp(browser: Browser): Promise<Page> {
  const context = await browser.newContext({
    baseURL: PHONE_URL,
    storageState: { cookies: [], origins: [] },
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
  });
  const app = await context.newPage();
  apps.push(app);
  await app.goto("/");
  return app;
}

/** Signs a member in to the phone app on its own screen, with the code they are emailed. */
export async function signInToApp(
  app: Page,
  staff: APIRequestContext,
  email: string,
): Promise<void> {
  const before = await mailCount(staff, email);
  await app.getByRole("textbox", { name: "Email" }).fill(email);
  await app.getByRole("button", { name: "Email me a code" }).click();
  const code = await mailed(staff, email, /\b(\d{6})\b/, before);
  await app.getByRole("textbox", { name: /code/i }).fill(code);
  await app.getByRole("button", { name: "Sign in" }).click();
  await expect(app.getByRole("tab", { name: "Home" })).toBeVisible();
}

/** A member signed in on the gym's website, by the same emailed code. */
export async function signInOnWeb(
  browser: Browser,
  staff: APIRequestContext,
  baseURL: string,
  email: string,
): Promise<Page> {
  const member = await browser.newContext({
    baseURL,
    storageState: { cookies: [], origins: [] },
  });
  const before = await mailCount(staff, email);
  await member.request.post("/api/customer-auth/email-otp/send-verification-otp", {
    data: { email, type: "sign-in" },
    headers: { origin: baseURL },
  });
  const otp = await mailed(staff, email, /\b(\d{6})\b/, before);
  const answer = await member.request.post("/api/customer-auth/sign-in/email-otp", {
    data: { email, otp },
    headers: { origin: baseURL },
  });
  expect(answer.status(), await answer.text()).toBe(200);
  return await member.newPage();
}

/** One of the demo's people, by their name. */
export async function member(
  request: APIRequestContext,
  name: string,
): Promise<{ id: string; email: string; name: string }> {
  const { items } = await op<{
    items: { id: string; displayName: string; primaryEmail: string | null }[];
  }>(request, "person.list", {
    filter: { field: "displayName", op: "eq", value: name },
    limit: 5,
  });
  const found = items[0];
  expect(found, `${name} is in the demo gym`).toBeDefined();
  return { id: found?.id ?? "", email: found?.primaryEmail ?? "", name };
}

/** Presses a button that goes to the payment page, pays there, and closes it, as a phone does. */
export async function payFromApp(app: Page, press: string | RegExp): Promise<void> {
  const opened = app.context().waitForEvent("page");
  await app.getByRole("button", { name: press }).click();
  const page = await opened;
  await expect(page.getByRole("heading", { name: /Fake payment page/i })).toBeVisible();
  await page.getByRole("button", { name: "Pay", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Go back to the app" })).toBeVisible();
  await page.close();
}

/**
 * The day a member's next payment falls due, come already: the pretend payment provider takes it,
 * fails it, or ends a plan that was to end then. Waiting two weeks for it is no test. `recover` is
 * a payment that failed paid after all, which its pretend page for cards has no button for.
 */
export async function nextPayment(
  request: APIRequestContext,
  personId: string,
  step: "renew" | "fail" | "recover" = "renew",
): Promise<void> {
  const { items } = await op<{ items: { values: { subscription: string } }[] }>(
    request,
    "record.list",
    {
      object: "memberships.membership",
      filter: { field: "person", op: "eq", value: personId },
      limit: 1,
    },
  );
  const answer = await request.post("/gatekeeper/fake/subscription", {
    data: { subscriptionId: items[0]?.values.subscription, step },
  });
  expect(await answer.json()).toEqual({ moved: true });
}

/** Opens one of the app's tabs, from wherever it is (a page over the tabs is left first). */
export async function openTab(
  app: Page,
  name: "Home" | "Book" | "Calendar" | "Training" | "Account",
) {
  await app.goto("/");
  await app.getByRole("tab", { name }).click();
  await expect(app.getByRole("heading", { level: 1, name })).toBeVisible();
}

/** The demo's first location. */
const FIRST = "Kestrel Lane Gym";

/** Book, at the first location, on a day so many from today. */
export async function bookOn(app: Page, day: number) {
  await openTab(app, "Book");
  await app.getByRole("radio", { name: FIRST }).click();
  await app.getByRole("tablist", { name: "Days" }).getByRole("tab").nth(day).click();
  await expect(app.getByRole("progressbar", { name: "Loading classes" })).toHaveCount(0);
}

/** The first day from tomorrow on with a class so named, its page opened. */
export async function openClass(app: Page, name: RegExp, last = 13): Promise<number> {
  for (let day = 1; day <= last; day += 1) {
    await bookOn(app, day);
    const klass = app.getByRole("button", { name }).first();
    if (await klass.count()) {
      await klass.click();
      return day;
    }
  }
  throw new Error(`no class like ${name} in the next ${last} days`);
}

/**
 * One more class of a kind the gym runs, `minutes` from the last quarter hour: whenever the days
 * are run, there is one still to come today.
 */
export async function classSoon(
  request: APIRequestContext,
  title: string,
  minutes: number,
  staffMember?: string,
): Promise<{ id: string }> {
  const quarter = 15 * 60_000;
  const starts = Math.floor(Date.now() / quarter) * quarter + minutes * 60_000;
  const { items } = await op<{ items: { values: Record<string, unknown> }[] }>(
    request,
    "record.list",
    {
      object: "bookings.class",
      filter: { field: "title", op: "eq", value: title },
      limit: 1,
    },
  );
  const like = items[0]?.values;
  return op<{ id: string }>(request, "record.create", {
    object: "bookings.class",
    values: {
      classType: like?.classType,
      title,
      startsAt: new Date(starts).toISOString(),
      endsAt: new Date(starts + 45 * 60_000).toISOString(),
      timezone: "Australia/Sydney",
      location: like?.location,
      staffMember: staffMember ?? like?.staffMember,
      places: 12,
    },
  });
}

/** A day of the gym's, `days` from today, as its screens and its operations write it. */
export function gymDay(days = 0): string {
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Australia/Sydney" }).format(
    new Date(),
  );
  return new Date(Date.parse(`${today}T00:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);
}

/** A failed test says what each phone showed: the report's own page is the gym's side of it. */
export const test = base.extend<{ phones: undefined }>({
  phones: [
    // biome-ignore lint/correctness/noEmptyPattern: Playwright reads the fixtures asked for here.
    async ({}, use, info) => {
      apps.length = 0;
      await use(undefined);
      if (info.status === info.expectedStatus) return;
      for (const app of apps) {
        console.log(
          `The phone showed:\n${await app
            .locator("body")
            .ariaSnapshot({ timeout: 2_000 })
            .catch(() => "nothing")}`,
        );
      }
    },
    { auto: true },
  ],
});
export { expect };
