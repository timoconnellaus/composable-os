// The crew's day (stage 96 step 6), one journey: the office books a visit today with a crew
// member on it; the crew member, signed in with the Crew role, sees it among their visits and
// marks it on the way, on site and done; the office sees it done, in the record and on the
// Schedule's day. The crew's phone app draws this
// day (My day); it has no end-to-end harness, so the journey runs on the operations the app calls,
// with the crew's own session. All text is fixture text.
import { expect, type Page, test } from "@playwright/test";
import { open, staffAccount, unique, watchRefusals } from "./helpers.ts";

async function op<T>(page: Page, name: string, input: unknown, ok = true): Promise<T> {
  const response = await page.request.post(`/api/v1/op/${name}`, {
    data: input,
    headers: { "idempotency-key": crypto.randomUUID() },
  });
  const body = (await response.json()) as { data?: T; error?: unknown };
  if (ok) expect(response.status(), `${name}: ${JSON.stringify(body).slice(0, 300)}`).toBe(200);
  return body.data as T;
}

interface MyVisit {
  id: string;
  state: string;
  crewNotes?: string | null;
  job: { id: string; title: string };
  site: { address: string } | null;
}

test("a crew member sees today's visit and marks it on the way, on site and done", async ({
  page,
  browser,
  baseURL,
}) => {
  test.setTimeout(120_000);
  // Rostering too: the office's Schedule reads who works when.
  for (const id of ["rostering", "jobs"]) {
    await op(page, "extension.install", { id, shipped: true }, false);
  }
  const crew = await staffAccount(browser, page, baseURL ?? "", unique("Crew "), {
    packRole: "jobs.crew",
  });
  try {
    const customer = await op<{ id: string }>(page, "person.create", {
      givenName: "Chloe",
      familyName: unique("Fixture"),
    });
    const title = unique("No hot water ");
    const job = await op<{ jobId: string }>(page, "x.jobs.enquire", {
      title,
      customerId: customer.id,
      site: { line1: "88 Fixture Street", suburb: "Newtown", postcode: "2042" },
    });
    const type = await op<{ id: string }>(page, "record.create", {
      object: "jobs.visittype",
      values: { name: unique("Service call "), defaultMinutes: 60 },
    });
    // Half an hour from now, on the business's today: in the last half hour of its day, a
    // minute from now, so the visit is on the day the Schedule opens on.
    const me = await op<{ today: string; zone: string }>(page, "x.rostering.me", {});
    const dayOf = (at: Date) =>
      new Intl.DateTimeFormat("en-CA", { timeZone: me.zone, dateStyle: "short" }).format(at);
    const soon = new Date(Date.now() + 30 * 60_000);
    const starts = (dayOf(soon) === me.today ? soon : new Date(Date.now() + 60_000)).toISOString();
    const booked = await op<{ visitId: string }>(page, "x.jobs.bookVisit", {
      jobId: job.jobId,
      visitTypeId: type.id,
      starts,
      crewNotes: "Fixture note: knock at the front door.",
      crew: [{ staffId: crew.id, lead: true }],
    });

    // The crew member's own session: their app shell asks for nothing it may not have.
    const watch = watchRefusals(crew.page);
    await open(crew.page, "/");
    await watch.settled();
    expect(watch.refused).toEqual([]);

    const mine = await op<{ visits: MyVisit[] }>(crew.page, "x.jobs.myVisits", { days: 1 });
    const visit = mine.visits.find((v) => v.id === booked.visitId);
    expect(visit).toMatchObject({
      state: "booked",
      crewNotes: "Fixture note: knock at the front door.",
      job: { id: job.jobId, title },
    });
    expect(visit?.site?.address).toContain("88 Fixture Street");
    // What the crew reads of the job has no prices.
    const detail = await op<Record<string, unknown>>(crew.page, "x.jobs.myJob", {
      jobId: job.jobId,
    });
    expect(JSON.stringify(detail)).not.toMatch(/unitPrice/);

    for (const [name, state] of [
      ["x.jobs.markOnTheWay", "on_the_way"],
      ["x.jobs.markOnSite", "on_site"],
      ["x.jobs.markDone", "done"],
    ] as const) {
      await op(crew.page, name, { visitId: booked.visitId });
      const now = await op<{ visits: MyVisit[] }>(crew.page, "x.jobs.myVisits", { days: 1 });
      expect(now.visits.find((v) => v.id === booked.visitId)?.state, name).toBe(state);
    }

    // The office sees the visit done.
    const record = await op<{ values: Record<string, unknown> }>(page, "record.get", {
      object: "jobs.visit",
      id: booked.visitId,
    });
    expect(record.values.state).toBe("done");
    // And on the Schedule's day: the visit is drawn done (the muted chip), though its time has
    // not come yet, because its crew marked it.
    await page.goto("/s/jobs/schedule");
    const screen = page.locator('[data-screen="jobs/schedule"]');
    await screen.getByRole("tab", { name: "Day", exact: true }).click();
    const chip = screen.getByRole("button", { name: new RegExp(title) }).locator("visible=true");
    await expect(chip).toHaveCount(1, { timeout: 30_000 });
    await expect(chip).toHaveClass(/bg-muted\/50/);
  } finally {
    await crew.context.close();
  }
});
