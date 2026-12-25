// The office's Schedule (stage 104 step 7), one journey: a job is waiting for a visit; the office
// opens the Schedule from the staff app, presses Book a visit, chooses the job and a day, then a
// time and who goes; the week shows the visit under that person; Undo takes it off again. The
// Schedule is Jobs' screen in the admin (`/s/jobs/schedule`), given Rostering's hooks because it
// names that pack (`uses`, ADR 1385). All text is fixture text.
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

test("the office books a waiting job from the Schedule, undoes it, books it again, sees it on the day and moves it", async ({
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
    const customer = await op<{ id: string }>(page.request, "person.create", {
      givenName: "Chloe",
      familyName: unique("Fixture"),
    });
    const title = unique("Dead power point ");
    await op(page.request, "x.jobs.enquire", {
      title,
      customerId: customer.id,
      site: { line1: "88 Fixture Street", suburb: "Newtown", postcode: "2042" },
    });
    await op(page.request, "record.create", {
      object: "jobs.visittype",
      values: { name: unique("Service call "), defaultMinutes: 60 },
    });

    await page.goto("/s/jobs/schedule");
    const screen = page.locator('[data-screen="jobs/schedule"]');
    // A week with nothing booked offers the visits to arrange in place of Book a visit: both
    // open the same sheet.
    const book = screen
      .getByRole("button", { name: /^(Book a visit|Open Visits to arrange)$/ })
      .locator("visible=true");
    /** Books the waiting job on the last day offered, with the tradie on it. */
    const bookIt = async () => {
      await expect(book.first()).toBeEnabled({ timeout: 60_000 });
      await book.first().click();

      // Which job, and which day: the last day offered, clear of anything else booked.
      const choose = page.getByRole("dialog", { name: "Book a visit" });
      await choose.getByText(title, { exact: true }).click();
      await choose.getByRole("combobox", { name: "Day" }).click();
      await page.getByRole("option").last().click();
      await choose.getByRole("button", { name: "Choose a time" }).click();

      // The Book sheet: who goes, then book.
      const sheet = page.getByRole("dialog").filter({ hasText: "Fixture Street" });
      await sheet.getByText(tradie.name, { exact: true }).locator("visible=true").first().click();
      await sheet
        .getByRole("button", { name: /^Book visit/ })
        .locator("visible=true")
        .first()
        .click();
    };
    await bookIt();

    // The page says so, and the week (opened on that visit's week) shows it under who goes.
    const note = screen.getByRole("alert").filter({ hasText: "Visit booked for" });
    await expect(note).toBeVisible({ timeout: 30_000 });
    const chips = screen.getByRole("button", { name: new RegExp(title) }).locator("visible=true");
    await expect(chips).toHaveCount(1);
    await expect(
      screen.getByText(tradie.name, { exact: true }).locator("visible=true"),
    ).toHaveCount(1);

    await note.getByRole("button", { name: "Undo" }).click();
    await expect(note).toBeHidden();
    await expect(chips).toHaveCount(0);

    // Booked again, then moved from the week: the visit pressed, "Move visit", the first of the
    // times that work. The page says where it went, and its undo puts it back.
    await bookIt();
    await expect(note).toBeVisible({ timeout: 30_000 });
    await expect(chips).toHaveCount(1);

    // The Day tab opens on that visit's day, with the visit in the column of who goes.
    await screen.getByRole("tab", { name: "Day" }).click();
    await expect(screen.getByText(new RegExp(title)).locator("visible=true").first()).toBeVisible({
      timeout: 30_000,
    });
    await expect(screen.getByText(tradie.name).locator("visible=true").first()).toBeVisible();
    await screen.getByRole("tab", { name: "Week" }).click();
    await expect(chips).toHaveCount(1);
    await chips.first().click();
    await page
      .getByRole("button", { name: "Move visit", exact: true })
      .locator("visible=true")
      .first()
      .click();
    // The sheet offers only times the host says work for the crew: the first is taken.
    const offered = page
      .getByRole("radiogroup", { name: "Times that work" })
      .locator("visible=true");
    await expect(offered.getByRole("radio").first()).toBeVisible({ timeout: 30_000 });
    await offered.getByRole("radio").first().click();
    await page
      .getByRole("button", { name: "Move visit", exact: true })
      .locator("visible=true")
      .last()
      .click();
    const moved = screen.getByRole("alert").filter({ hasText: "Visit moved to" });
    await expect(moved).toBeVisible({ timeout: 30_000 });
    await moved.getByRole("button", { name: "Undo" }).click();
    await expect(moved).toBeHidden();
    await expect(chips).toHaveCount(1);
  } finally {
    await tradie.context.close();
  }
});
