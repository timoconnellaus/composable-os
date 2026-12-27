// Usual hours (stage 104 step 8, ADR 1389), one journey on Rostering's Hours screen
// (`/s/rostering/hours`): the office sets a person's usual hours with Thursday at TAFE; next week
// reads 32 hours with Thursday "At TAFE"; hours on that Thursday warn first and go ahead with
// "Add anyway", for that week only; Undo puts the TAFE day back; and the office's Schedule says
// the tradie's crew does not work that Thursday, on the week and, with a visit booked, on the Day.
// All text is fixture text.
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

/** A local date some days on. */
const addDays = (date: string, days: number) =>
  new Date(Date.parse(`${date}T00:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);

test("the office sets usual hours with a TAFE day, gives hours on it for one week, and undoes that", async ({
  page,
  browser,
  baseURL,
}) => {
  test.setTimeout(180_000);
  await installShipped(page.request, "rostering");
  const tradie = await staffAccount(browser, page, baseURL ?? "", unique("Hours Liam "));
  try {
    const me = await op<{ today: string }>(page.request, "x.rostering.me", {});
    // The Thursday of next week, where no day has passed.
    const weekday = (new Date(`${me.today}T00:00:00Z`).getUTCDay() + 6) % 7;
    const thursday = addDays(me.today, 7 - weekday + 3);

    await page.goto("/s/rostering/hours");
    const screen = page.locator('[data-screen="rostering/hours"]');
    await screen
      .getByRole("button", { name: `Set ${tradie.name}'s usual hours` })
      .locator("visible=true")
      .first()
      .click({ timeout: 60_000 });

    // Change usual hours: Monday to Friday is offered; Thursday comes off, with its reason.
    const change = page
      .getByRole("dialog")
      .filter({ hasText: `Change ${tradie.name}'s usual hours` });
    await change
      .getByRole("toolbar", { name: "Days" })
      .getByRole("button", { name: "Thursday" })
      .click();
    await change.getByRole("combobox", { name: /Thursday/ }).click();
    await page.getByRole("option", { name: "TAFE" }).click();
    await change.getByRole("button", { name: "Save" }).click();
    await expect(change).toHaveCount(0, { timeout: 30_000 });

    // Next week: four days of eight paid hours, and Thursday says why not.
    await screen.getByRole("button", { name: "Next week" }).click();
    const row = screen.getByRole("row").filter({ hasText: tradie.name });
    await expect(row).toContainText("32 h this week", { timeout: 30_000 });
    await expect(row).toContainText("At TAFE");

    // Hours on that Thursday: a warning first, then "Add anyway".
    await screen.getByRole("button", { name: "Add an exception" }).first().click();
    const add = page.getByRole("dialog").filter({ hasText: "Add an exception" });
    await add.getByRole("combobox", { name: "Who" }).click();
    await page.getByRole("option", { name: tradie.name }).click();
    await add.getByLabel("Day").fill(thursday);
    await add.getByRole("button", { name: "Add an exception" }).click();
    await expect(add.getByRole("alert")).toContainText("TAFE", { timeout: 30_000 });
    await add.getByRole("button", { name: "Add anyway" }).click();
    await expect(add).toHaveCount(0, { timeout: 30_000 });

    // That week only: 40 hours, said with its Undo.
    const said = screen.getByRole("status").filter({ hasText: "that day only" });
    await expect(said).toBeVisible({ timeout: 30_000 });
    await expect(row).toContainText("40 h this week");
    await expect(row).toContainText("this week only");

    await said.getByRole("button", { name: "Undo" }).click();
    await expect(row).toContainText("32 h this week", { timeout: 30_000 });
    await expect(row).toContainText("At TAFE");

    // The same hours on the office's Schedule: the tradie's crew says who does not work the
    // Thursday, before anything is booked on it.
    await installShipped(page.request, "jobs");
    const van = await op<{ id: string }>(page.request, "record.create", {
      object: "jobs.crewteam",
      values: { name: unique("Van ") },
    });
    await op(page.request, "record.create", {
      object: "jobs.crewmember",
      values: { crew: van.id, staff: tradie.id, lead: true },
    });
    await page.goto("/s/jobs/schedule");
    const schedule = page.locator('[data-screen="jobs/schedule"]');
    await schedule.getByRole("button", { name: "Next week" }).locator("visible=true").click();
    // The tradie is named twice: under their crew's name, though nothing is booked, and in
    // the box on the day they do not work. (Other runs' crews may be on the page too.)
    await expect(
      schedule.getByText(tradie.name, { exact: true }).locator("visible=true"),
    ).toHaveCount(2, { timeout: 30_000 });
    await expect(
      schedule.getByText("Not working", { exact: true }).locator("visible=true").first(),
    ).toBeVisible();

    // A second person joins the crew and a visit is booked for it that Thursday: the tradie at
    // TAFE is left off, and the Day says so under the crew's name.
    const mate = await staffAccount(browser, page, baseURL ?? "", unique("Hours Dale "), {
      packRole: "jobs.crew",
    });
    try {
      await op(page.request, "record.create", {
        object: "jobs.crewmember",
        values: { crew: van.id, staff: mate.id, lead: false },
      });
      const type = await op<{ id: string }>(page.request, "record.create", {
        object: "jobs.visittype",
        values: { name: unique("Service call "), defaultMinutes: 60 },
      });
      const job = await op<{ jobId: string }>(page.request, "x.jobs.enquire", {
        title: unique("Hours fixture job "),
        site: { line1: "88 Fixture Street" },
      });
      await op(page.request, "x.jobs.bookVisit", {
        jobId: job.jobId,
        visitTypeId: type.id,
        starts: `${thursday}T10:00:00.000Z`,
        crewTeamId: van.id,
      });
      // The page is opened again: the crew changed behind it.
      await page.goto("/s/jobs/schedule");
      await schedule.getByRole("tab", { name: "Day", exact: true }).click();
      // Day by day to that Thursday, told beside the page's name.
      const heading = schedule
        .getByTestId("page-header")
        .getByText(/^[A-Z][a-z]+day \d+ /)
        .locator("visible=true");
      const there = new RegExp(`^Thursday ${Number(thursday.slice(8))} `);
      const next = schedule.getByRole("button", { name: "Next day" }).locator("visible=true");
      for (let day = 0; day < 14; day += 1) {
        if (there.test((await heading.first().textContent()) ?? "")) break;
        await next.first().click();
      }
      await expect(heading.first()).toHaveText(there);
      const line = schedule.getByText(`Not working: ${tradie.name}`).locator("visible=true");
      await expect(line.first()).toBeVisible({ timeout: 30_000 });
    } finally {
      await mate.context.close();
    }
  } finally {
    await tradie.context.close();
  }
});
