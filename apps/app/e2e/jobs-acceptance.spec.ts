// The customer's approval and sign-off on the business's phone (stage 39 step 4, ADR 0753), one
// test per journey:
//   - approving a change once: the crew starts it, the phone opens the page on the desk origin,
//     the customer says it is them, reads the change and its prices, types their name and
//     approves; the variation is approved;
//   - a change that changed while shown: the office reprices it, approving is refused with "Look
//     again" and shows the new price; a newer start for the same change ends the older page;
//   - declining a change, with a reason;
//   - signing finished work off on site: whoever is there for the customer signs, with no prices.
// The desk origin is its own hostname (desk.localhost locally), with its own cookies and no staff
// sign-in. The office's calls go through the staff API. All text is fixture text.
import { type APIRequestContext, type Browser, expect, type Page, test } from "@playwright/test";
import { scene } from "./factory-scene.ts";
import { unique } from "./helpers.ts";

const PORT = Number(process.env.E2E_PORT ?? 5179);
const DESK = `http://desk.localhost:${PORT}`;
const PHONE = { width: 390, height: 844 };
const VARIATION = "jobs.variation";

async function op<T>(request: APIRequestContext, name: string, input: unknown, ok = true) {
  const response = await request.post(`/api/v1/op/${name}`, {
    data: input,
    headers: { "idempotency-key": crypto.randomUUID() },
  });
  const body = (await response.json()) as { data?: T; error?: unknown };
  if (ok) expect(response.status(), `${name}: ${JSON.stringify(body).slice(0, 300)}`).toBe(200);
  return body.data as T;
}

/** The business's phone: the system browser view, holding no sign-in of anyone's. */
async function phone(browser: Browser) {
  const context = await browser.newContext({
    baseURL: DESK,
    viewport: PHONE,
    hasTouch: true,
    isMobile: true,
    storageState: { cookies: [], origins: [] },
  });
  return { context, page: await context.newPage() };
}

/** Jobs installed, and the business's wording published at both of its points. */
async function ready(page: Page) {
  await op(page.request, "extension.install", { id: "jobs", shipped: true }, false);
  const { id: documentId } = await op<{ id: string }>(page.request, "agreement.create", {
    title: unique("Our terms for changes "),
    kind: "terms",
  });
  const saved = await op<{ hash: string; rev: number }>(page.request, "agreement.draft.save", {
    id: documentId,
    body: {
      blocks: [
        {
          type: "paragraph",
          content: [{ type: "text", text: "Approved changes are charged as shown." }],
        },
      ],
    },
    tickLabel: "I have read these terms",
  });
  await op(page.request, "agreement.publish", {
    documentId,
    draftHash: saved.hash,
    draftRev: saved.rev,
    number: 1,
    change: "small",
  });
  await op(page.request, "agreement.attach", { documentId, points: ["variation", "signoff"] });
}

/** A fixed-price job for a new customer, with a priced variation proposed on it. */
async function jobWithChange(page: Page) {
  const familyName = unique("Fixture");
  const customer = await op<{ id: string }>(page.request, "person.create", {
    givenName: "Casey",
    familyName,
    emails: [{ email: `${unique("casey")}@example.com` }],
  });
  const job = await op<{ jobId: string }>(page.request, "x.jobs.enquire", {
    title: unique("Kitchen rewire "),
    customerId: customer.id,
    site: { line1: "12 Fixture Street", suburb: "Newtown", postcode: "2042" },
  });
  const change = await op<{ variationId: string; lineIds: string[] }>(
    page.request,
    "x.jobs.proposeVariation",
    {
      jobId: job.jobId,
      title: "Two extra power points",
      why: "Asked for on site",
      askedBy: "customer",
      lines: [{ description: "Double power point", quantity: 2, unit: "each" }],
    },
  );
  const line = await op<{ id: string }>(page.request, "x.jobs.editLine", {
    lineId: change.lineIds[0],
    unitPrice: 120,
  });
  return {
    jobId: job.jobId,
    variationId: change.variationId,
    lineId: line.id,
    name: `Casey ${familyName}`,
  };
}

const startApproval = (page: Page, variationId: string) =>
  op<{ url: string; endsAt: string }>(page.request, "x.jobs.startApproval", {
    variationId,
    customerPresent: true,
  });

/** The phone's address for a page: the desk origin's /accept, its token in the fragment. */
const onPhone = (url: string) => `/accept#${url.split("#")[1]}`;

test("the customer approves a change on the business's phone, once", async ({ page, browser }) => {
  await ready(page);
  const job = await jobWithChange(page);
  const { url } = await startApproval(page, job.variationId);
  expect(url.startsWith(`${DESK}/accept#`)).toBe(true);
  const device = await phone(browser);

  await scene(
    device.page,
    "The phone opens the page: the change, its prices and whether this is the customer",
    async () => {
      await device.page.goto(onPhone(url));
      await expect(
        device.page.getByRole("heading", { name: "Two extra power points" }),
      ).toBeVisible();
      await expect(device.page.getByText("Double power point")).toBeVisible();
      await expect(device.page.getByText(/Total: \$240\.00/)).toBeVisible();
      await expect(device.page.getByText(/a copy goes to c•••@e•••\.com/)).toBeVisible();
      await expect(
        device.page.getByRole("heading", { name: `Are you ${job.name}?` }),
      ).toBeVisible();
      // Nothing is captured until they say they are the customer.
      await expect(device.page.locator("form[data-agree]")).toHaveCount(0);
      // The token is gone from the address bar once used.
      expect(new URL(device.page.url()).hash).toBe("");
    },
  );

  await scene(
    device.page,
    "The customer says it is them, and the page asks them to agree",
    async () => {
      await device.page.getByRole("button", { name: `Yes, I am ${job.name}` }).click();
      await expect(device.page.locator("form[data-agree]").getByRole("checkbox")).toBeVisible();
    },
  );

  await scene(device.page, "The customer types their name and approves", async () => {
    const form = device.page.locator("form[data-agree]");
    await form.getByRole("checkbox").check();
    await form.getByLabel("Your full name").fill(job.name);
    await form.getByRole("button", { name: "Approve" }).click();
    await expect(
      device.page.getByRole("heading", { name: "Approved: please hand the phone back" }),
    ).toBeVisible();
  });

  const variation = await op<{ values: Record<string, unknown> }>(page.request, "record.get", {
    object: VARIATION,
    id: job.variationId,
  });
  expect(variation.values).toMatchObject({ state: "approved", decidedBy: "customer" });

  await device.context.close();
  // The same link on another phone (or this one again) opens nothing.
  const again = await phone(browser);
  await scene(again.page, "The same link opens nothing a second time", async () => {
    await again.page.goto(onPhone(url));
    await expect(
      again.page.getByRole("heading", { name: "This page cannot be opened" }),
    ).toBeVisible();
  });
  await again.context.close();
});

test("a change repriced while shown is looked at again; a newer start ends the older page", async ({
  page,
  browser,
}) => {
  await ready(page);
  const job = await jobWithChange(page);
  const first = await startApproval(page, job.variationId);
  const device = await phone(browser);

  await scene(device.page, "The customer is reading the change on the phone", async () => {
    await device.page.goto(onPhone(first.url));
    await device.page.getByRole("button", { name: `Yes, I am ${job.name}` }).click();
    await expect(device.page.getByText(/Total: \$240\.00/)).toBeVisible();
  });

  // The office reprices the line while the customer reads.
  await op(page.request, "x.jobs.editLine", { lineId: job.lineId, unitPrice: 150 });

  await scene(
    device.page,
    "Approving is refused: it changed, so the new price is shown",
    async () => {
      const form = device.page.locator("form[data-agree]");
      await form.getByRole("checkbox").check();
      await form.getByLabel("Your full name").fill(job.name);
      await form.getByRole("button", { name: "Approve" }).click();
      await expect(
        device.page.getByText("This changed since it was shown. Look again."),
      ).toBeVisible();
      await expect(device.page.getByText(/Total: \$300\.00/)).toBeVisible();
    },
  );

  // The crew starts it again (a new phone, or a QR code): the older page ends.
  await startApproval(page, job.variationId);

  await scene(device.page, "The older page has ended", async () => {
    await device.page.reload();
    await expect(device.page.getByRole("heading", { name: "This page has ended" })).toBeVisible();
  });
  const variation = await op<{ values: Record<string, unknown> }>(page.request, "record.get", {
    object: VARIATION,
    id: job.variationId,
  });
  expect(variation.values.state).toBe("proposed");
  await device.context.close();
});

test("the customer declines a change on the business's phone", async ({ page, browser }) => {
  await ready(page);
  const job = await jobWithChange(page);
  const { url } = await startApproval(page, job.variationId);
  const device = await phone(browser);

  await scene(device.page, "The customer reads the change and chooses Decline", async () => {
    await device.page.goto(onPhone(url));
    await device.page.getByRole("button", { name: `Yes, I am ${job.name}` }).click();
    await device.page.getByRole("button", { name: "Decline" }).click();
    await expect(
      device.page.getByRole("heading", { name: "Decline Two extra power points?" }),
    ).toBeVisible();
  });

  await scene(device.page, "They say why and decline it", async () => {
    await device.page.getByLabel("Why (optional)").fill("Not this time");
    await device.page.getByRole("button", { name: "Decline the change" }).click();
    await expect(
      device.page.getByRole("heading", { name: "Declined: please hand the phone back" }),
    ).toBeVisible();
  });

  const variation = await op<{ values: Record<string, unknown> }>(page.request, "record.get", {
    object: VARIATION,
    id: job.variationId,
  });
  expect(variation.values).toMatchObject({ state: "declined", decisionNote: "Not this time" });
  await device.context.close();
});

test("the work is signed off on site by whoever is there for the customer", async ({
  page,
  browser,
}) => {
  await ready(page);
  const job = await jobWithChange(page);
  await op(page.request, "x.jobs.approveVariation", {
    variationId: job.variationId,
    note: "Said yes on the phone",
  });
  await op(page.request, "x.jobs.writeWorkDone", {
    jobId: job.jobId,
    workDone: "Rewired the kitchen and fitted two extra power points.",
  });
  const { url } = await op<{ url: string }>(page.request, "x.jobs.startSignOff", {
    jobId: job.jobId,
  });
  const device = await phone(browser);

  await scene(device.page, "The phone shows the finished work, with no prices", async () => {
    await device.page.goto(onPhone(url));
    await expect(
      device.page.getByText("Rewired the kitchen and fitted two extra power points."),
    ).toBeVisible();
    await expect(device.page.getByText("12 Fixture Street, Newtown, 2042")).toBeVisible();
    await expect(device.page.getByText("Two extra power points", { exact: true })).toBeVisible();
    await expect(device.page.getByText(/\$/)).toHaveCount(0);
    await expect(device.page.getByRole("button", { name: "Decline" })).toHaveCount(0);
  });

  await scene(device.page, "The tenant types their name and signs it off", async () => {
    const form = device.page.locator("form[data-agree]");
    await form.getByRole("checkbox").check();
    await form.getByLabel("Your full name").fill("Terry Tenant");
    await form.getByRole("button", { name: "Sign off" }).click();
    await expect(
      device.page.getByRole("heading", { name: "Signed off: please hand the phone back" }),
    ).toBeVisible();
  });

  const signed = await op<{ values: Record<string, unknown> }>(page.request, "record.get", {
    object: "jobs.job",
    id: job.jobId,
  });
  expect(signed.values.signedOffAt).toBeTruthy();
  await device.context.close();
});
