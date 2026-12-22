// The office types in a new job after a call and books it (stage 104 step 3): a customer who is
// not on file, where the work is and what it is, then the same job booked on the week, then a
// second job for the same customer, who the host says may be on file. The
// first customer's own journey: nothing is made beforehand but the type of work and who goes.
import { type APIRequestContext, expect, test } from "@playwright/test";
import { installShipped, staffAccount, unique } from "./helpers.ts";

async function op<T>(request: APIRequestContext, name: string, input: unknown) {
  const response = await request.post(`/api/v1/op/${name}`, {
    data: input,
    headers: { "idempotency-key": crypto.randomUUID() },
  });
  const body = (await response.json()) as { data?: T; error?: unknown };
  expect(response.status(), `${name}: ${JSON.stringify(body).slice(0, 300)}`).toBe(200);
  return body.data as T;
}

test("the office types a new job for a new customer, then books it", async ({
  page,
  browser,
  baseURL,
}) => {
  test.setTimeout(180_000);
  for (const id of ["rostering", "jobs"]) await installShipped(page.request, id);
  const tradie = await staffAccount(browser, page, baseURL ?? "", unique("Goes "), {
    packRole: "jobs.crew",
  });
  try {
    await op(page.request, "record.create", {
      object: "jobs.visittype",
      values: { name: unique("Service call "), defaultMinutes: 60 },
    });
    const work = unique("Power point not working ");
    const first = unique("Mel");
    const mobile = `04${String(Date.now()).slice(-8)}`;

    await page.goto("/s/jobs/schedule");
    const screen = page.locator('[data-screen="jobs/schedule"]');
    await screen.getByRole("button", { name: "New job", exact: true }).click();
    const form = page.getByRole("dialog").filter({ hasText: "New job" });

    // Add job with nothing typed: the form goes to the first missed field and says what it needs.
    await form.getByRole("button", { name: "Add job" }).click();
    await expect(form.getByText("Add a first name")).toBeVisible();
    await expect(form.getByText("Add a mobile number")).toBeVisible();

    await form.getByLabel("First name").fill(first);
    await form.getByLabel("Mobile").fill(mobile);
    await form
      .getByLabel(/^(Street address|Address)/)
      .first()
      .fill("88 Fixture Street");
    // The test business's time zone names no country, so the office picks one; a business in
    // Sydney starts on Australia.
    const country = form.getByRole("combobox", { name: /^Country/ });
    if ((await country.textContent())?.includes("Pick a country")) {
      await country.click();
      await page.getByRole("option", { name: "Australia", exact: true }).click();
    }
    await form.getByLabel("The work").fill(work);
    await form.getByRole("button", { name: "Add job" }).click();

    // The page says so, and goes straight on to booking it: the new job is chosen. (The sheet
    // opens over the page at once, so the note is found by its words.)
    await expect(screen.getByText(`Job added for ${first}`)).toBeVisible({ timeout: 30_000 });
    const choose = page.getByRole("dialog", { name: "Book a visit" });
    await expect(choose.getByText(work, { exact: true })).toBeVisible({ timeout: 30_000 });
    await choose.getByRole("button", { name: "Choose a time" }).click();
    const sheet = page.getByRole("dialog").filter({ hasText: "Fixture Street" });
    await sheet.getByText(tradie.name, { exact: true }).locator("visible=true").first().click();
    await sheet
      .getByRole("button", { name: /^Book visit/ })
      .locator("visible=true")
      .first()
      .click();
    await expect(screen.getByRole("alert").filter({ hasText: "Visit booked for" })).toBeVisible({
      timeout: 30_000,
    });
    await expect(
      screen.getByRole("button", { name: new RegExp(work) }).locator("visible=true"),
    ).toHaveCount(1);

    // The same customer calls again: the host says they may be on file, and the office says it
    // is them. No second customer is made.
    const again = unique("Light switch loose ");
    await screen.getByRole("button", { name: "New job", exact: true }).click();
    await form.getByLabel("First name").fill(first);
    await form.getByLabel("Mobile").fill(mobile);
    await form
      .getByLabel(/^(Street address|Address)/)
      .first()
      .fill("88 Fixture Street");
    if ((await country.textContent())?.includes("Pick a country")) {
      await country.click();
      await page.getByRole("option", { name: "Australia", exact: true }).click();
    }
    await form.getByLabel("The work").fill(again);
    await form.getByRole("button", { name: "Add job" }).click();
    await expect(form.getByText(`${first} may already be on file`)).toBeVisible({
      timeout: 30_000,
    });
    await form.getByRole("button", { name: "Use this person" }).first().click();
    await expect(screen.getByText(`Job added for ${first}`)).toBeVisible({ timeout: 30_000 });
    await expect(choose.getByText(again, { exact: true })).toBeVisible({ timeout: 30_000 });
    const people = await op<{ items: unknown[] }>(page.request, "person.list", {
      filter: { field: "givenName", op: "eq", value: first },
    });
    expect(people.items).toHaveLength(1);
  } finally {
    await tradie.context.close();
  }
});
