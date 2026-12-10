// The office's week (stage 96 step 3), one journey: a visit is shared by two crew members; the
// office opens it from the week and removes one of them, who leaves the visit and the week while
// the other stays on it. The week is the Jobs schedule block mounted where it sits (`/blocks`,
// development only), given Rostering's hooks for who goes where. All text is fixture text.
//
// Clocks: the host decides "today" in the business's zone, so the visit is placed on a weekday
// a week or more ahead, at 10 am there, and the week is opened on that day.
import { type APIRequestContext, expect, type Page, test } from "@playwright/test";
import { staffAccount, unique } from "./helpers.ts";

async function op<T>(request: APIRequestContext, name: string, input: unknown, ok = true) {
  const response = await request.post(`/api/v1/op/${name}`, {
    data: input,
    headers: { "idempotency-key": crypto.randomUUID() },
  });
  const body = (await response.json()) as { data?: T; error?: unknown };
  if (ok) expect(response.status(), `${name}: ${JSON.stringify(body).slice(0, 300)}`).toBe(200);
  return body.data as T;
}

const DAY = 86_400_000;

/** A weekday (Monday to Friday) at least `ahead` days after `today` (YYYY-MM-DD). */
function weekdayAfter(today: string, ahead: number): string {
  let at = Date.parse(`${today}T00:00:00Z`) + ahead * DAY;
  while ([0, 6].includes(new Date(at).getUTCDay())) at += DAY;
  return new Date(at).toISOString().slice(0, 10);
}

/** The instant it is `hour` o'clock on `day` in `zone`. */
function inZone(day: string, hour: number, zone: string): string {
  const guess = Date.parse(`${day}T${String(hour).padStart(2, "0")}:00:00Z`);
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-CA", {
      timeZone: zone,
      hourCycle: "h23",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
    })
      .formatToParts(guess)
      .map((p) => [p.type, p.value]),
  );
  const local = Date.parse(
    `${parts.year}-${parts.month}-${parts.day}T${parts.hour}:${parts.minute}:00Z`,
  );
  return new Date(guess - (local - guess)).toISOString();
}

/** Opens a block where it sits and waits until it has drawn (the page has no app shell). */
async function mount(page: Page, path: string): Promise<void> {
  await page.goto(path);
  await expect(page.locator("main[data-block] > *").first()).toBeVisible({ timeout: 30_000 });
  await expect(page.locator('[aria-busy="true"]')).toHaveCount(0, { timeout: 30_000 });
}

test("the office removes one of a shared visit's crew, who leaves the week", async ({
  page,
  browser,
  baseURL,
}) => {
  test.setTimeout(120_000);
  // The week reads who goes where from Rostering's shifts.
  for (const id of ["rostering", "jobs"]) {
    await op(page.request, "extension.install", { id, shipped: true }, false);
  }
  const [stays, leaves] = await Promise.all(
    ["Stays ", "Leaves "].map((name) =>
      staffAccount(browser, page, baseURL ?? "", unique(name), { packRole: "jobs.crew" }),
    ),
  );
  try {
    const { today, zone } = await op<{ today: string; zone: string }>(
      page.request,
      "x.rostering.me",
      {},
    );
    const day = weekdayAfter(today, 8);
    const customer = await op<{ id: string }>(page.request, "person.create", {
      givenName: "Chloe",
      familyName: unique("Fixture"),
    });
    const title = unique("Leaking tap ");
    const job = await op<{ jobId: string }>(page.request, "x.jobs.enquire", {
      title,
      customerId: customer.id,
      site: { line1: "88 Fixture Street", suburb: "Newtown", postcode: "2042" },
    });
    const type = await op<{ id: string }>(page.request, "record.create", {
      object: "jobs.visittype",
      values: { name: unique("Service call "), defaultMinutes: 60 },
    });
    await op(page.request, "x.jobs.bookVisit", {
      jobId: job.jobId,
      visitTypeId: type.id,
      starts: inZone(day, 10, zone),
      crew: [
        { staffId: stays.id, lead: true },
        { staffId: leaves.id, lead: false },
      ],
    });

    const props = { packs: ["rostering"], from: day };
    await mount(
      page,
      `/blocks?block=jobs-schedule&component=ScheduleWeek&props=${encodeURIComponent(JSON.stringify(props))}`,
    );
    // The page draws the desk's week and the phone's day; only the desk's is shown here.
    const week = page.locator("main[data-block]");
    const shown = (text: string) => week.getByText(text, { exact: true }).locator("visible=true");
    // Both are in the week, each with the visit.
    await expect(shown(stays.name)).toHaveCount(1);
    await expect(shown(leaves.name)).toHaveCount(1);
    const chips = week.getByRole("button", { name: new RegExp(title) }).locator("visible=true");
    await expect(chips).toHaveCount(2);

    await chips.first().click();
    const sheet = page.getByRole("dialog");
    await expect(sheet.getByText(title).locator("visible=true").first()).toBeVisible();
    const card = sheet
      .locator("div")
      .filter({ hasText: leaves.name })
      .filter({ has: page.getByRole("button", { name: "Remove" }) })
      .locator("visible=true")
      .last();
    await expect(card.getByRole("button", { name: "Remove" })).toHaveCount(1);
    await card.getByRole("button", { name: "Remove" }).click();

    // The sheet closes and the week is drawn again without them; the other stays on the visit.
    await expect(sheet).toBeHidden();
    await expect(shown(leaves.name)).toHaveCount(0);
    await expect(shown(stays.name)).toHaveCount(1);
    await expect(chips).toHaveCount(1);
  } finally {
    await Promise.all([stays.context.close(), leaves.context.close()]);
  }
});
