// A quote from its job to its answer (stage 104 step 18, one journey): the office sends the quote
// from the job's own page and its card appears on the Quotes board, the job says where the card is
// and opens it, the customer accepts on their phone, the card moves by itself, and the job is ready
// to book. All text is fixture text; no email leaves the host.
import { createHash, randomBytes } from "node:crypto";
import { type APIRequestContext, expect, test } from "@playwright/test";
import { installShipped, unique } from "./helpers.ts";
import { localSql } from "./local-database.ts";
import { scene } from "./scene.ts";

async function op<T>(request: APIRequestContext, name: string, input: unknown): Promise<T> {
  const response = await request.post(`/api/v1/op/${name}`, {
    data: input,
    headers: { "idempotency-key": crypto.randomUUID() },
  });
  const body = (await response.json()) as { data?: T; error?: unknown };
  expect(response.status(), `${name}: ${JSON.stringify(body).slice(0, 300)}`).toBe(200);
  return body.data as T;
}

/** The link the quote's email carries: its row by the token's hash, and the token. */
function linkTo(quoteId: string): string {
  const token = randomBytes(32).toString("hex");
  const id = `rln_${randomBytes(13).toString("hex").toUpperCase().slice(0, 26)}`;
  localSql(
    `INSERT INTO core_record_link (id, object, record_id, token_hash, created_at, created_by) VALUES ('${id}', 'quote', '${quoteId}', '${createHash("sha256").update(token).digest("hex")}', '${new Date().toISOString()}', 'e2e');`,
  );
  return `/quote/${quoteId}?token=${token}`;
}

/** Quote terms: without them no quote is sent. */
async function quoteTerms(request: APIRequestContext) {
  const { id } = await op<{ id: string }>(request, "agreement.create", {
    title: unique("Quote terms "),
    kind: "terms",
  });
  const saved = await op<{ hash: string; rev: number }>(request, "agreement.draft.save", {
    id,
    body: {
      blocks: [{ type: "paragraph", content: [{ type: "text", text: "Fixture quote terms." }] }],
    },
    tickLabel: "I agree to the quote terms",
  });
  await op(request, "agreement.publish", {
    documentId: id,
    draftHash: saved.hash,
    draftRev: saved.rev,
    number: 1,
    change: "small",
  });
  await op(request, "agreement.attach", { documentId: id, points: ["quote"] });
}

test("a quote sent from its job has a card, and the customer's yes makes the job ready to book", async ({
  page,
  browser,
  baseURL,
}) => {
  test.setTimeout(240_000);
  const request = page.request;
  for (const id of ["rostering", "jobs", "pipelines"]) await installShipped(request, id);
  const origin = new URL(baseURL ?? "").origin;
  await op(request, "order.settings.update", { currency: "AUD", returnOrigins: [origin] });
  await op(request, "invoice.settings.update", {
    taxRates: [{ key: "gst", label: "GST", rate: 1000, retired: false }],
    defaultTaxRate: "gst",
    amountsIncludeTax: false,
  });
  await quoteTerms(request);

  const pipeline = unique("Quotes ");
  const move = async (name: string, signal: string) =>
    (
      await op<{ id: string }>(request, "x.pipelines.moveSave", {
        name: unique(name),
        signals: [signal],
      })
    ).id;
  await op(request, "x.pipelines.pipelineSave", {
    name: pipeline,
    oneCardFor: "record",
    steps: [{ name: "Quote sent", movesOn: await move("when a quote is sent ", "quote.sent") }],
    ends: [
      {
        name: "Accepted",
        type: "won",
        movesOn: await move("when a quote is accepted ", "quote.accepted"),
      },
      { name: "Declined", type: "lost" },
    ],
  });

  const name = unique("Robin ");
  const { id: customer } = await op<{ id: string }>(request, "person.create", {
    givenName: name.trim(),
    emails: [{ email: `${unique("robin")}@customers.test`.toLowerCase() }],
  });
  const work = unique("Replace hot water system ");
  const { jobId } = await op<{ jobId: string }>(request, "x.jobs.enquire", {
    title: work,
    customerId: customer,
    pricing: "quote",
    site: { line1: "14 Fixture Street", suburb: "Newtown", postcode: "2042" },
  });
  await op(request, "x.jobs.addLine", {
    jobId,
    kind: "estimate",
    description: "Hot water system",
    quantity: 1,
    unitPrice: 800,
  });

  const header = page.locator('[data-screen="jobs/header"]');
  const quote = page.locator('[data-screen="jobs/quote"]');
  const pipelines = page.locator('[data-screen="jobs/pipelines"]');

  await scene(page, "The office sends the quote from the job", async () => {
    await page.goto(`/x/jobs.job/${jobId}`);
    await expect(pipelines.getByText("Not on a pipeline yet")).toBeVisible({ timeout: 30_000 });
    await expect(quote.getByText("$800.00").first()).toBeVisible();
    await expect(page.getByRole("tab")).toHaveText([
      "Overview",
      "Visits",
      "Quote",
      "Invoice",
      "Photos",
    ]);
    // The answer to the send is lost on its way back: the host has sent the quote all the same.
    const sends: (string | undefined)[] = [];
    await page.route("**/api/v1/op/quote.send", async (route) => {
      sends.push(route.request().headers()["idempotency-key"]);
      if (sends.length > 1) return route.continue();
      await route.fetch();
      return route.abort("connectionreset");
    });
    await header.getByRole("button", { name: "Send quote" }).click();
    await expect(header.getByRole("status")).toContainText("Quote sent", { timeout: 30_000 });
    expect(sends).toHaveLength(2);
    expect(sends[1]).toBe(sends[0]);
    await page.unroute("**/api/v1/op/quote.send");
    await expect(quote.getByText("Total including GST")).toBeVisible();
    await expect(quote.getByText("$880.00").first()).toBeVisible();
  });

  await scene(page, "The job keeps what the customer says about offers", async () => {
    const said = page.locator('[data-screen="jobs/customer"]');
    await expect(said.getByText("Not asked")).toBeVisible({ timeout: 30_000 });
    await said.getByRole("button", { name: "Record answer" }).click();
    await page.getByRole("dialog").getByRole("button", { name: "Yes please" }).click();
    await expect(said.getByText(/^Yes · Asked by /)).toBeVisible({ timeout: 30_000 });
  });

  await scene(page, "The job says where the quote's card is, and opens it", async () => {
    await expect(pipelines.getByText(pipeline)).toBeVisible({ timeout: 60_000 });
    await expect(pipelines.getByText("Quote sent · since today")).toBeVisible();
    await pipelines.getByRole("link", { name: "Open card" }).click();
    const card = page.getByRole("dialog");
    await expect(card.getByText(work).first()).toBeVisible({ timeout: 30_000 });
    await expect(card.getByText("Quote sent").first()).toBeVisible();
    await expect(card.getByText(/^Job J-\d+$/)).toBeVisible();
  });

  const { quoteIds } = await op<{ quoteIds: string[] }>(request, "x.jobs.jobQuote", { jobId });
  expect(quoteIds).toHaveLength(1);
  const phone = await browser.newContext({
    baseURL: origin,
    viewport: { width: 390, height: 844 },
    storageState: { cookies: [], origins: [] },
  });
  const guest = await phone.newPage();
  try {
    await scene(guest, "The customer accepts it on their phone", async () => {
      await guest.goto(linkTo(quoteIds[0] as string));
      const accept = guest.getByTestId("quote-accept");
      await accept.getByRole("checkbox").check({ timeout: 30_000 });
      await accept.getByRole("textbox").first().fill(name);
      await accept.getByRole("button", { name: "Accept quote" }).click();
      await expect(guest.getByTestId("document-status")).toContainText("You accepted this quote", {
        timeout: 30_000,
      });
    });
  } finally {
    await phone.close();
  }

  await scene(page, "The card has moved by itself, and the job is ready to book", async () => {
    await page.goto(`/x/jobs.job/${jobId}`);
    await expect(pipelines.getByText("Accepted · since today")).toBeVisible({ timeout: 60_000 });
    await header.getByRole("link", { name: "Book a visit" }).click();
    const choose = page.getByRole("dialog", { name: "Book a visit" });
    await expect(choose.getByText(work, { exact: true })).toBeVisible({ timeout: 30_000 });
    await expect(choose.getByRole("button", { name: "Choose a time" })).toBeEnabled();
  });
});
