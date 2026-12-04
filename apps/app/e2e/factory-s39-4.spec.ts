// Stage 39 step 4 (docs/stages/39-jobs.md, "Step 4: acceptance of a record"), on screen: the
// hand-over on the business's phone. The office prepares a job through the host; the crew starts
// the hand-over; the customer (or someone on site) uses the page the URL opens, on the desk origin,
// in a phone-sized browser with no sign-in of anyone's. All names and text are fixture text.
import { type APIRequestContext, type Browser, expect, type Page, test } from "@playwright/test";
import { unique } from "./helpers.ts";

const PORT = Number(process.env.E2E_PORT ?? 5179);
const DESK = `http://desk.localhost:${PORT}`;
const PHONE = { width: 390, height: 844 };

async function op<T = Record<string, unknown>>(
  request: APIRequestContext,
  name: string,
  input: unknown,
): Promise<T> {
  const response = await request.post(`/api/v1/op/${name}`, {
    data: input,
    headers: { "idempotency-key": crypto.randomUUID() },
  });
  const body = (await response.json()) as { data?: T; error?: unknown };
  expect(response.status(), `${name}: ${JSON.stringify(body).slice(0, 400)}`).toBe(200);
  return body.data as T;
}

/** A call expected to be refused: its status and body. */
async function refused(request: APIRequestContext, name: string, input: unknown) {
  const response = await request.post(`/api/v1/op/${name}`, {
    data: input,
    headers: { "idempotency-key": crypto.randomUUID() },
  });
  const text = await response.text();
  expect(response.status(), `${name} should be refused: ${text.slice(0, 300)}`).not.toBe(200);
  return text;
}

/** A phone's browser with no sign-in, as the system browser view the app opens. */
async function phone(browser: Browser) {
  const context = await browser.newContext({
    viewport: PHONE,
    hasTouch: true,
    isMobile: true,
    storageState: { cookies: [], origins: [] },
  });
  return { context, page: await context.newPage() };
}

/** The URL a start answered, whatever the answer's field names. */
function urlOf(answer: Record<string, unknown>): string {
  const url = Object.values(answer).find(
    (v): v is string => typeof v === "string" && v.startsWith("http"),
  );
  expect(url, JSON.stringify(answer)).toBeDefined();
  return String(url);
}

async function attachWording(request: APIRequestContext, point: "variation" | "signoff") {
  const { id } = await op<{ id: string }>(request, "agreement.create", {
    title: unique(`Fixture ${point} wording `),
    kind: "terms",
  });
  const saved = await op<{ hash: string; rev: number }>(request, "agreement.draft.save", {
    id,
    body: {
      blocks: [
        { type: "paragraph", content: [{ type: "text", text: `Fixture ${point} wording.` }] },
      ],
    },
    tickLabel: "I agree to this fixture",
    how: "typed",
  });
  await op(request, "agreement.publish", {
    documentId: id,
    draftHash: saved.hash,
    draftRev: saved.rev,
    number: 1,
    change: "small",
  });
  await op(request, "agreement.attach", { documentId: id, points: [point] });
}

type Rec = { id: string; values: Record<string, unknown> };

/** The customer Casey, with an address at example.com, and a fixed-price job at a site. */
async function jobFor(request: APIRequestContext) {
  const familyName = unique("Fixture");
  const person = await op<{ id: string }>(request, "person.create", {
    givenName: "Casey",
    familyName,
    emails: [{ email: `${unique("casey")}@example.com` }],
  });
  const title = unique("Rewire the kitchen ");
  const job = await op<{ jobId: string }>(request, "x.jobs.enquire", {
    title,
    customerId: person.id,
    billing: "fixed",
    site: { line1: "12 Fixture Street", suburb: "Newtown", postcode: "2042" },
  });
  return { personId: person.id, name: `Casey ${familyName}`, jobId: job.jobId, title };
}

/** A proposed variation on the job, its two lines priced: 2 x 85.00 and 5 x 12.00. */
async function pricedVariation(request: APIRequestContext, jobId: string) {
  const title = unique("Extra power point ");
  const v = await op<{ variationId: string; lineIds: string[] }>(
    request,
    "x.jobs.proposeVariation",
    {
      jobId,
      title,
      why: "Customer asked on site",
      askedBy: "customer",
      lines: [
        { description: "Double power point", quantity: 2 },
        { description: "Cable run", quantity: 5, unit: "m" },
      ],
    },
  );
  const lineIds: string[] = [];
  for (const [i, lineId] of v.lineIds.entries()) {
    const priced = await op<{ id: string }>(request, "x.jobs.editLine", {
      lineId,
      unitPrice: i === 0 ? 85 : 12,
    });
    lineIds.push(priced.id);
  }
  return { variationId: v.variationId, lineIds, title };
}

const get = (request: APIRequestContext, object: string, id: string) =>
  op<Rec>(request, "record.get", { object, id });

/** Types the name and agrees: answering "Are you …?" first when the page asks it. */
async function agree(page: Page, typed: string, button: RegExp) {
  const yes = page.getByRole("button", { name: /^Yes/ });
  if (await yes.isVisible().catch(() => false)) await yes.click();
  const tick = page.getByRole("checkbox");
  if ((await tick.count()) > 0) await tick.first().check();
  await page.getByRole("textbox", { name: /name/i }).first().fill(typed);
  await page.getByRole("button", { name: button }).first().click();
}

test.beforeAll(async ({ browser }) => {
  const context = await browser.newContext({ storageState: "e2e/.auth/user.json" });
  // Jobs as the dev server ships it (scripts/dev-setup.mjs), as the other packs' specs install
  // theirs.
  await op(context.request, "extension.install", { id: "jobs", shipped: true });
  await context.close();
});

let worded = false;
/** The business's wording at both points, attached once (before it, nobody can approve). */
async function ensureWording(request: APIRequestContext) {
  if (worded) return;
  await attachWording(request, "variation");
  await attachWording(request, "signoff");
  worded = true;
}

test("the customer approves a variation on the business's phone, once", async ({
  page,
  browser,
}) => {
  test.setTimeout(240_000);
  const request = page.request;
  await ensureWording(request);
  const job = await jobFor(request);
  const v = await pricedVariation(request, job.jobId);
  let url = "";

  await test.step("given a priced variation, when the crew starts an approval with the customer present, then it answers a URL at /accept on the desk origin", async () => {
    url = urlOf(
      await op(request, "x.jobs.startApproval", {
        variationId: v.variationId,
        customerPresent: true,
      }),
    );
    expect(url.startsWith(`${DESK}/accept`)).toBe(true);
  });

  const customer = await phone(browser);
  await test.step("when the URL is opened, then the page shows the job, the variation, its lines with their prices and the total, asks if they are the customer, and says where the copy goes, masked", async () => {
    await customer.page.goto(url);
    await expect(customer.page.getByText(v.title).first()).toBeVisible({ timeout: 30_000 });
    await expect(customer.page.getByText(job.title).first()).toBeVisible();
    await expect(customer.page.getByText("Double power point").first()).toBeVisible();
    await expect(customer.page.getByText("Cable run").first()).toBeVisible();
    // Each line's unit price (the spec: description, quantity, unit and unit price) and the total:
    // 2 x 85.00 + 5 x 12.00 = 230.00.
    await expect(customer.page.getByText(/85\.00/).first()).toBeVisible();
    await expect(customer.page.getByText(/12\.00/).first()).toBeVisible();
    await expect(customer.page.getByText(/230\.00/).first()).toBeVisible();
    await expect(customer.page.getByText(new RegExp(`Are you ${job.name}`))).toBeVisible();
    await expect(customer.page.getByText(/c•••@e•••\.com/).first()).toBeVisible();
  });

  await test.step("when the page calls a staff operation, or a staff session calls the page's, then each is refused", async () => {
    for (const path of ["/api/desk/record.list", "/api/v1/op/record.list"]) {
      const r = await customer.context.request.post(`${DESK}${path}`, {
        data: { object: "jobs.job" },
        headers: { origin: DESK, "content-type": "application/json" },
      });
      expect(r.status(), path).not.toBe(200);
    }
    const staffCookies = (await page.context().cookies())
      .map((c) => `${c.name}=${c.value}`)
      .join("; ");
    const r = await request.post(`${DESK}/api/desk/handover.show`, {
      data: {},
      headers: { origin: DESK, "content-type": "application/json", cookie: staffCookies },
    });
    // Refused: by its status, or by an error in its body with no data (the page's calls may answer
    // a refusal in the body, as a screen to show).
    const body = (await r.json().catch(() => ({}))) as { data?: unknown; error?: unknown };
    expect(
      r.status() !== 200 || (body.error !== undefined && body.data === undefined),
      JSON.stringify(body),
    ).toBe(true);
  });

  await test.step("when the customer types their name and approves, then the variation and its lines are approved in one go, decided by the customer", async () => {
    await agree(customer.page, "Casey Fixture", /Approve/);
    await expect
      .poll(async () => (await get(request, "jobs.variation", v.variationId)).values.state, {
        timeout: 30_000,
      })
      .toBe("approved");
    const decided = await get(request, "jobs.variation", v.variationId);
    expect(decided.values.decidedBy).toBe("customer");
    expect(decided.values.decidedAt).toBeTruthy();
    for (const lineId of v.lineIds) {
      expect((await get(request, "jobs.line", lineId)).values.state).toBe("approved");
    }
  });

  await test.step("when the URL is opened a second time, then it shows nothing of the variation", async () => {
    const again = await phone(browser);
    await again.page.goto(url);
    await again.page.waitForLoadState("networkidle");
    await expect(again.page.getByText(v.title)).toHaveCount(0);
    await expect(again.page.getByRole("button", { name: /Approve/ })).toHaveCount(0);
    await again.context.close();
  });

  await test.step("when anyone changes the approved variation's title, then it is refused", async () => {
    await refused(request, "record.update", {
      object: "jobs.variation",
      id: v.variationId,
      values: { title: "Something else" },
    });
    await refused(request, "x.jobs.startApproval", {
      variationId: v.variationId,
      customerPresent: true,
    });
  });
  await customer.context.close();
});

test("a variation changed after the page was shown is not approved; a newer start ends the older URL", async ({
  page,
  browser,
}) => {
  test.setTimeout(240_000);
  const request = page.request;
  await ensureWording(request);
  const job = await jobFor(request);
  const v = await pricedVariation(request, job.jobId);

  await test.step("given a second approval started for the same variation, when the first URL is opened, then it shows nothing of the variation", async () => {
    const first = urlOf(
      await op(request, "x.jobs.startApproval", {
        variationId: v.variationId,
        customerPresent: true,
      }),
    );
    const second = urlOf(
      await op(request, "x.jobs.startApproval", {
        variationId: v.variationId,
        customerPresent: true,
      }),
    );
    const old = await phone(browser);
    await old.page.goto(first);
    await old.page.waitForLoadState("networkidle");
    await expect(old.page.getByText(v.title)).toHaveCount(0);
    await old.context.close();

    const current = await phone(browser);
    await current.page.goto(second);
    await expect(current.page.getByText(v.title).first()).toBeVisible({ timeout: 30_000 });

    await test.step("when the office changes the variation's title while it is shown and the customer approves, then it is refused as changed and nothing is written", async () => {
      await op(request, "record.update", {
        object: "jobs.variation",
        id: v.variationId,
        values: { title: `${v.title} (changed)` },
      });
      await agree(current.page, "Casey Fixture", /Approve/);
      await expect(
        current.page.getByText("This changed since it was shown. Look again."),
      ).toBeVisible({ timeout: 30_000 });
      const after = await get(request, "jobs.variation", v.variationId);
      expect(after.values.state).toBe("proposed");
      for (const lineId of v.lineIds) {
        expect((await get(request, "jobs.line", lineId)).values.state).toBe("draft");
      }
    });
    await current.context.close();
  });
});

test("the customer declines a variation on the business's phone", async ({ page, browser }) => {
  test.setTimeout(240_000);
  const request = page.request;
  await ensureWording(request);
  const job = await jobFor(request);
  const v = await pricedVariation(request, job.jobId);
  const url = urlOf(
    await op(request, "x.jobs.startApproval", {
      variationId: v.variationId,
      customerPresent: true,
    }),
  );

  await test.step("given the page open, when the customer declines with a reason, then the variation is declined, decided by the customer", async () => {
    const customer = await phone(browser);
    await customer.page.goto(url);
    await expect(customer.page.getByText(v.title).first()).toBeVisible({ timeout: 30_000 });
    const yes = customer.page.getByRole("button", { name: /^Yes/ });
    if (await yes.isVisible().catch(() => false)) await yes.click();
    await customer.page
      .getByRole("button", { name: /Decline/ })
      .first()
      .click();
    // The reason's field, whatever its label calls it ("Reason", "Why"), in a dialog or on a page.
    const reason = customer.page.getByRole("textbox", { name: /reason|why/i }).first();
    await expect(reason).toBeVisible({ timeout: 15_000 });
    await reason.fill("Too dear for now");
    const confirm = customer.page.getByRole("dialog").getByRole("button", { name: /Decline/ });
    if (await confirm.isVisible().catch(() => false)) await confirm.click();
    else
      await customer.page
        .getByRole("button", { name: /Decline/ })
        .last()
        .click();
    await expect
      .poll(async () => (await get(request, "jobs.variation", v.variationId)).values.state, {
        timeout: 30_000,
      })
      .toBe("declined");
    expect((await get(request, "jobs.variation", v.variationId)).values.decidedBy).toBe("customer");
    await customer.context.close();
  });
});

test("someone on site signs the job off on the business's phone", async ({ page, browser }) => {
  test.setTimeout(240_000);
  const request = page.request;
  await ensureWording(request);
  const job = await jobFor(request);
  const workDone = `Rewired the kitchen and fitted six downlights ${unique("")}.`;
  let url = "";

  await test.step("given a job with its work done written, when a sign-off is started, then it answers a URL at /accept on the desk origin", async () => {
    await refused(request, "x.jobs.startSignOff", { jobId: job.jobId });
    await op(request, "record.update", {
      object: "jobs.job",
      id: job.jobId,
      values: { workDone },
    });
    url = urlOf(await op(request, "x.jobs.startSignOff", { jobId: job.jobId }));
    expect(url.startsWith(`${DESK}/accept`)).toBe(true);
  });

  const before = await get(request, "jobs.job", job.jobId);
  await test.step("when the URL is opened, then it shows the job, the work done and the site's address, and no prices", async () => {
    const onSite = await phone(browser);
    await onSite.page.goto(url);
    await expect(onSite.page.getByText(workDone).first()).toBeVisible({ timeout: 30_000 });
    await expect(onSite.page.getByText(job.title).first()).toBeVisible();
    await expect(onSite.page.getByText(/12 Fixture Street/).first()).toBeVisible();
    await expect(onSite.page.getByText(/[$£€]\s?\d/)).toHaveCount(0);
    await expect(onSite.page.getByRole("button", { name: /Decline/ })).toHaveCount(0);

    await test.step("when a tenant types their name and signs, then the job is signed off, its stage is unchanged, and its title and work done are held", async () => {
      await agree(onSite.page, "Terry Tenant", /Sign/);
      await expect
        .poll(async () => (await get(request, "jobs.job", job.jobId)).values.signedOffAt, {
          timeout: 30_000,
        })
        .toBeTruthy();
      const after = await get(request, "jobs.job", job.jobId);
      expect(after.values.stage).toBe(before.values.stage);
      await refused(request, "record.update", {
        object: "jobs.job",
        id: job.jobId,
        values: { title: "Another title" },
      });
      await refused(request, "record.update", {
        object: "jobs.job",
        id: job.jobId,
        values: { workDone: "Something else" },
      });
    });
    await onSite.context.close();
  });

  await test.step("when the office moves the job to Signed off, then it is accepted; a second sign-off is refused as already signed off", async () => {
    const job2 = await get(request, "jobs.job", job.jobId);
    const stages = await op<{ items: Rec[] }>(request, "record.list", {
      object: "jobs.stage",
      limit: 200,
    });
    const signedOff = stages.items.find(
      (s) => s.values.name === "Signed off" && s.values.pipeline === job2.values.pipeline,
    );
    expect(signedOff).toBeDefined();
    await op(request, "record.update", {
      object: "jobs.job",
      id: job.jobId,
      values: { stage: signedOff?.id },
    });
    const text = await refused(request, "x.jobs.startSignOff", { jobId: job.jobId });
    expect(text).toContain("already_signed_off");
  });
});
