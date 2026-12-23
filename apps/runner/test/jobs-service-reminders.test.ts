// Stage 104 step 18: work a customer needs again, from the paid job to the reminder and the next
// booking. The Jobs and Pipelines packs as shipped, on real Postgres and the real automations; a
// stand-in for the text provider records what it is handed, so nothing is sent.
//   - the daily check notes the services that have come due, once for each job, and leaves out
//     work done again since, work in hand, work not due yet and work due long ago;
//   - a card already on the board moves to the step that waits for it, and a customer with no
//     card starts on that step, not the board's first;
//   - the reminder names the service and goes only to a customer who said yes; the others are
//     listed with why, and a yes recorded later sends it;
//   - a visit booked for that work marks the service booked and ends the card.
import {
  type ActingUser,
  type ExtensionHost,
  type IntegrationRuntime,
  type InvocationContext,
  invokeByName,
  refreshSchemaRegistry,
  runFollowUpsDue,
} from "@composable-os/core";
import { env } from "@composable-os/db/testing/env";
import { beforeAll, describe, expect, it } from "vitest";
import { automationHost } from "../src/automations/host.ts";
import { runAutomationCron } from "../src/automations/schedule.ts";
import { dispatch, runWorkflows, withEvents } from "./automation-fixture.ts";
import { rawSql } from "./database.ts";
import { createAdmin, db, host, unique } from "./helpers.ts";
import { packFiles } from "./pack-files.ts";

const SHIPPED = { pipelines: packFiles("pipelines"), jobs: packFiles("jobs") };

const shippedHost: ExtensionHost = {
  ...host,
  shipped: async () => [
    ...(await host.shipped()).filter((s) => !(s.id in SHIPPED)),
    ...Object.keys(SHIPPED).map((id) => ({ id, version: "0.1.0" })),
  ],
  commitShipped: (id) =>
    id in SHIPPED
      ? host.commit({
          id,
          files: SHIPPED[id as keyof typeof SHIPPED],
          message: `Shipped ${id}`,
          author: { name: "Composable OS", email: "release@composableos.dev" },
        })
      : host.commitShipped(id),
};

let admin: ActingUser;
const run = <T>(name: string, input: unknown) =>
  invokeByName(name, input, {
    actor: "human",
    user: admin,
    origin: { surface: "ui" },
    db,
    extensionHost: shippedHost,
    automationHost: automationHost(env),
  } satisfies InvocationContext) as Promise<T>;

const handed: { body: string }[] = [];
const integrations = {
  callAsHost: async (input: { args: unknown[] }) => {
    handed.push({ body: JSON.stringify(input.args) });
    return { value: { status: "sent", segments: 1 }, pending: [], applied: [], failed: [] };
  },
} as unknown as IntegrationRuntime;

/** A zone where it is about midday now: outside quiet hours whenever the test runs. */
const middayZone = () => {
  const hours = 12 - new Date().getUTCHours();
  return hours === 0 ? "Etc/GMT" : `Etc/GMT${hours > 0 ? "-" : "+"}${Math.abs(hours)}`;
};

type Rec = { id: string; values: Record<string, unknown> };
const list = async (object: string, field: string, value: string) =>
  (
    await run<{ items: Rec[] }>("record.list", {
      object,
      filter: { field, op: "eq", value },
      limit: 100,
    })
  ).items;

let next = 0;
async function customer(givenName: string, answer?: "yes" | "no") {
  const { id } = await run<{ id: string }>("person.create", {
    givenName,
    familyName: unique("S"),
    phones: [{ number: `+614${String(41_000_000 + next++).padStart(8, "0")}` }],
  });
  if (answer) await say(id, answer);
  return id;
}

const say = (personId: string, value: "yes" | "no") =>
  run("person.contact.record", {
    personId,
    choices: [{ scope: "news_and_offers", channel: "text", value }],
    how: "staff_on_request",
    reason: "Asked on the phone",
    wording: "Can we text you service reminders and offers?",
  });

const ago = (months: number, days = 0) => {
  const at = new Date();
  at.setUTCDate(1);
  at.setUTCMonth(at.getUTCMonth() - months);
  const last = new Date(Date.UTC(at.getUTCFullYear(), at.getUTCMonth() + 1, 0)).getUTCDate();
  at.setUTCDate(Math.min(new Date().getUTCDate(), last));
  return new Date(at.getTime() - days * 86_400_000).toISOString();
};

let hotWater: string;
let gutters: string;
let paid: string;

/** A job of a type at a place, paid at `closed`; left open without it. */
async function job(customerId: string, workTypeId: string, closed?: string, siteId?: string) {
  const made = await run<{ jobId: string; siteId: string }>("x.jobs.enquire", {
    title: "Fixture job",
    customerId,
    workTypeId,
    ...(siteId
      ? { siteId }
      : { site: { line1: `${unique("")} Example St`, suburb: "Newtown", postcode: "2042" } }),
  });
  if (closed) {
    await run("record.update", { object: "jobs.job", id: made.jobId, values: { stage: paid } });
    // When a job closed is the host's to say, and it says now: put back to when this one was paid.
    await rawSql.run("UPDATE x_jobs_job SET closed_at = ? WHERE id = ?", closed, made.jobId);
  }
  return made;
}

interface Step {
  id: string;
  name: string;
}
let steps: Record<string, string>;
let board: string;

const daily = () =>
  runWorkflows(() => {
    const at = new Date();
    at.setUTCHours(8, 0, 0, 0);
    // Each check is a new day's: the same minute twice is one run.
    at.setUTCDate(at.getUTCDate() + ++checks);
    return runAutomationCron(env, at);
  });
let checks = 0;

const cardOf = async (personId: string) => (await list("pipelines.card", "person", personId))[0];
const followUps = (personId: string) =>
  rawSql.all<{ status: string; reason: string | null; detail: string | null }>(
    "SELECT status, reason, detail FROM core_follow_up WHERE person_id = ? AND kind = 'text' ORDER BY seq",
    personId,
  );

beforeAll(async () => {
  admin = await createAdmin();
  await run("extension.install", { id: "jobs", shipped: true });
  await run("extension.install", { id: "pipelines", shipped: true });
  await refreshSchemaRegistry(db.query);
  await run("routineMail.settings.update", {
    textCountries: ["AU"],
    textSegmentPriceMinor: 8,
    textLimitMinor: 100_000,
    quietZone: middayZone(),
    senderName: "Example Plumbing",
  });
  const now = new Date().toISOString();
  await rawSql.run(
    "INSERT INTO core_integration_connection (id, vendor, scope, owner_user_id, title, status, resources, created_at, updated_at) VALUES ('con_text_test', 'text', 'org', ?, 'Texts', 'active', ?, ?, ?)",
    admin.id,
    JSON.stringify([{ key: "text://sender", pattern: "text://sender" }]),
    now,
    now,
  );
  const stages = await run<{ items: Rec[] }>("record.list", { object: "jobs.stage", limit: 100 });
  paid = stages.items.find((s) => s.values.name === "Paid")?.id as string;
  const type = (name: string, dueAgainMonths: number) =>
    run<{ id: string }>("record.create", {
      object: "jobs.visittype",
      values: { name, defaultMinutes: 60, dueAgainMonths },
    });
  hotWater = (await type("Hot water service", 12)).id;
  gutters = (await type("Gutter clean", 6)).id;

  const signals = await run<{ items: { id: string; blanks: { key: string }[] }[] }>(
    "journey.signals",
    {},
  );
  // What a text about a service due can hold, offered where the step's words are written.
  expect(signals.items.find((s) => s.id === "jobs.serviceDue")?.blanks).toEqual([
    { key: "type of service", group: "The service due" },
  ]);
  const move = async (name: string, items: string[]) =>
    (await run<{ id: string }>("x.pipelines.moveSave", { name, signals: items })).id;
  const made = await run<{ id: string; steps: Step[] }>("x.pipelines.pipelineSave", {
    name: "Past customers",
    oneCardFor: "person",
    steps: [
      {
        name: "Job done",
        movesOn: await move("when a job is paid or its next is due", [
          "invoice.paid",
          "jobs.serviceDue",
        ]),
      },
      { name: "Service due", movesOn: await move("when a service is due", ["jobs.serviceDue"]) },
    ],
    ends: [
      {
        name: "Booked again",
        type: "won",
        movesOn: await move("when the service is booked", ["jobs.serviceBooked"]),
      },
    ],
  });
  board = made.id;
  steps = Object.fromEntries(made.steps.map((s) => [s.name, s.id]));
  await run("followUp.settings.update", { sendOnOwn: true });
  await run("followUp.plan.save", {
    key: `pipelines.step:${steps["Service due"]}`,
    items: [
      {
        id: "remind",
        after: 0,
        kind: "text",
        words: "Hi {first name}, time for your next one: {type of service}.",
      },
    ],
    stopOnReply: true,
  });
}, 180_000);

describe("work a customer needs again (stage 104 step 18)", () => {
  it("notes what has come due, reminds only who said yes, and ends the card when it is booked", async () => {
    const fiona = await customer("Fiona", "yes");
    const linda = await customer("Linda");
    const tom = await customer("Tom", "no");
    const last = await job(fiona, hotWater, ago(12, 1));
    await job(linda, hotWater, ago(12, 2));
    await job(tom, gutters, ago(6, 3));
    // Fiona's card is on the board from when her job was paid; the others have none.
    const before = await run<{ cardId: string }>("x.pipelines.cardAdd", {
      personId: fiona,
      stepId: steps["Job done"],
    });

    // Nothing is due for these: done again since, a job in hand, not yet, and long ago.
    const again = await customer("Again", "yes");
    const first = await job(again, hotWater, ago(12, 1));
    await job(again, hotWater, ago(3), first.siteId);
    const inHand = await customer("Inhand", "yes");
    const done = await job(inHand, hotWater, ago(12, 1));
    await job(inHand, hotWater, undefined, done.siteId);
    const early = await customer("Early", "yes");
    await job(early, hotWater, ago(11));
    const old = await customer("Old", "yes");
    await job(old, hotWater, ago(20));
    // In the Trash, and first in line: the others' services are noted all the same.
    const gone = await customer("Gone", "yes");
    await job(gone, hotWater, ago(12, 9));
    await run("person.delete", { id: gone });

    await daily();
    for (const p of [again, inHand, early, old]) {
      expect(await list("jobs.service", "customer", p)).toEqual([]);
      expect(await cardOf(p)).toBeUndefined();
    }
    const [service] = await list("jobs.service", "customer", fiona);
    expect(service?.values).toMatchObject({
      title: "Hot water service due",
      workType: hotWater,
      job: last.jobId,
      state: "due",
    });
    const moved = await cardOf(fiona);
    expect(moved?.id).toBe(before.cardId);
    for (const [p, why] of [
      [fiona, "Hot water service due"],
      [linda, "Hot water service due"],
      [tom, "Gutter clean due"],
    ] as const) {
      expect((await cardOf(p))?.values).toMatchObject({
        pipeline: board,
        step: steps["Service due"],
        status: "open",
        movedBy: "itself",
        movedWhy: why,
      });
    }

    const at = () => new Date(Date.now() + 60_000).toISOString();
    await runFollowUpsDue({ db, integrations }, at());
    expect(handed).toHaveLength(1);
    expect(handed[0]?.body).toContain("Hi Fiona, time for your next one: Hot water service.");
    expect((await followUps(fiona)).map((f) => f.status)).toEqual(["sent"]);
    expect(await followUps(linda)).toEqual([
      expect.objectContaining({ status: "not_sent", reason: "no_consent" }),
    ]);
    expect(await followUps(tom)).toEqual([expect.objectContaining({ status: "not_sent" })]);
    expect((await followUps(tom))[0]?.reason).not.toBe("no_consent");

    // The next morning makes nothing twice, and nobody is reminded again.
    await daily();
    expect(await list("jobs.service", "customer", fiona)).toHaveLength(1);
    await runFollowUpsDue({ db, integrations }, at());
    expect(handed).toHaveLength(1);

    // Linda is asked on the phone and says yes: the reminder that did not go goes now.
    await say(linda, "yes");
    await runFollowUpsDue({ db, integrations }, at());
    expect(handed).toHaveLength(2);
    expect(handed[1]?.body).toContain("Hi Linda, time for your next one: Hot water service.");

    // Fiona books: a job of that type with a visit on it.
    const nextJob = await job(fiona, hotWater, undefined, last.siteId);
    const booked = await withEvents(
      admin,
      "x.jobs.bookVisit",
      {
        jobId: nextJob.jobId,
        visitTypeId: hotWater,
        starts: new Date(Date.now() + 3 * 86_400_000).toISOString(),
      },
      { extensionHost: shippedHost },
    );
    await runWorkflows(() => dispatch(booked.messages));
    expect((await list("jobs.service", "customer", fiona))[0]?.values).toMatchObject({
      state: "booked",
      nextJob: nextJob.jobId,
    });
    expect((await cardOf(fiona))?.values).toMatchObject({
      step: steps["Booked again"],
      status: "won",
      movedWhy: "Service booked",
    });
    // Linda's stays: only Fiona's work is booked.
    expect((await cardOf(linda))?.values.step).toBe(steps["Service due"]);

    // Fiona's card put back by hand: no service is behind it, so no text names the booked one.
    const back = await withEvents(
      admin,
      "x.pipelines.cardMove",
      { cardId: before.cardId, stepId: steps["Service due"] },
      { extensionHost: shippedHost },
    );
    await runWorkflows(() => dispatch(back.messages));
    await runFollowUpsDue({ db, integrations }, at());
    expect(handed).toHaveLength(2);
    expect((await followUps(fiona)).at(-1)).toMatchObject({
      status: "not_sent",
      reason: "missing_detail",
    });
  }, 120_000);

  const at = () => new Date(Date.now() + 60_000).toISOString();
  const bookVisit = async (jobId: string, visitTypeId: string) => {
    const booked = await withEvents(
      admin,
      "x.jobs.bookVisit",
      { jobId, visitTypeId, starts: new Date(Date.now() + 5 * 86_400_000).toISOString() },
      { extensionHost: shippedHost },
    );
    await runWorkflows(() => dispatch(booked.messages));
  };
  /** A job with a customer and no type of work. */
  const untyped = async (customerId: string) =>
    (
      await run<{ id: string }>("record.create", {
        object: "jobs.job",
        values: { title: "Booked on the website", customer: customerId },
      })
    ).id;
  /** The same as a form on the website makes it: where it came from is the host's to write. */
  const fromWebsite = async (customerId: string) => {
    const id = await untyped(customerId);
    await rawSql.run("UPDATE x_jobs_job SET source = 'website' WHERE id = ?", id);
    return id;
  };
  /** A customer's services so far, as if noted eight days ago. */
  const weekOn = (customerId: string) =>
    rawSql.run(
      "UPDATE x_jobs_service SET created_at = ? WHERE customer = ?",
      ago(0, 8),
      customerId,
    );
  const drop = async (personId: string) => {
    const [service] = await list("jobs.service", "customer", personId);
    const deleted = await withEvents(
      admin,
      "record.delete",
      { object: "jobs.service", id: service?.id },
      { extensionHost: shippedHost },
    );
    await runWorkflows(() => dispatch(deleted.messages));
  };
  const stateOf = async (personId: string) =>
    (await list("jobs.service", "customer", personId)).map((s) => s.values.state);

  it("a job with no type of its own is what its visit is", async () => {
    const web = await customer("Web", "yes");
    await job(web, hotWater, ago(12, 1));
    await daily();
    expect(await stateOf(web)).toEqual(["due"]);
    await bookVisit(await fromWebsite(web), hotWater);
    expect(await stateOf(web)).toEqual(["booked"]);

    // One not read yet holds the reminder back; a visit for other work lets it go.
    const waiting = await customer("Waiting", "yes");
    await job(waiting, hotWater, ago(12, 1));
    const unread = await fromWebsite(waiting);
    await daily();
    expect(await stateOf(waiting)).toEqual([]);
    await bookVisit(unread, gutters);
    await daily();
    expect(await stateOf(waiting)).toEqual(["due"]);

    // One the office took is not a booking waiting to be read: it holds nothing back.
    const office = await customer("Office", "yes");
    await job(office, hotWater, ago(12, 1));
    await untyped(office);
    await daily();
    expect(await stateOf(office)).toEqual(["due"]);
  }, 120_000);

  it("a second service reminds a customer who did not answer the first", async () => {
    const quiet = await customer("Quiet", "yes");
    await job(quiet, hotWater, ago(12, 1));
    await daily();
    const before = handed.length;
    await runFollowUpsDue({ db, integrations }, at());
    await job(quiet, gutters, ago(6, 1));
    // Not in the same week: it would take the place of a reminder that had not gone.
    await daily();
    expect(await list("jobs.service", "customer", quiet)).toHaveLength(1);
    await weekOn(quiet);
    await daily();
    // One offer a day at most: the second goes the next day.
    await runFollowUpsDue({ db, integrations }, at());
    expect((await followUps(quiet)).map((f) => f.status)).toEqual(["sent", "due"]);
    const tomorrow = new Date(Date.now() + 86_400_000 + 120_000).toISOString();
    await runFollowUpsDue({ db, integrations }, tomorrow);
    const words = handed.slice(before).filter((h) => h.body.includes("Hi Quiet"));
    expect(words).toHaveLength(2);
    expect(words[1]?.body).toContain("time for your next one: Gutter clean.");
    expect(await list("pipelines.card", "person", quiet)).toHaveLength(1);
    expect((await cardOf(quiet))?.values.movedWhy).toBe("Gutter clean due");
  }, 120_000);

  it("work paid without a visit here is booked, and a deleted service is not made again", async () => {
    const walkUp = await customer("Walkup", "yes");
    const last = await job(walkUp, hotWater, ago(12, 1));
    const other = await customer("Other", "yes");
    await job(other, hotWater, ago(12, 1));
    await daily();
    expect(await stateOf(walkUp)).toEqual(["due"]);
    await job(walkUp, hotWater, ago(0), last.siteId);

    await drop(other);
    await daily();
    expect(await stateOf(walkUp)).toEqual(["booked"]);
    expect(await stateOf(other)).toEqual(["notNeeded"]);
  }, 120_000);

  it("two services due on one morning are noted a week apart, and booking one leaves the other", async () => {
    const both = await customer("Both", "yes");
    const first = await job(both, hotWater, ago(12, 1));
    await job(both, gutters, ago(6, 1), first.siteId);
    await daily();
    expect(await stateOf(both)).toEqual(["due"]);
    await weekOn(both);
    await daily();
    expect(await stateOf(both)).toEqual(["due", "due"]);
    const services = await list("jobs.service", "customer", both);
    const about = (await cardOf(both))?.values.aboutId;
    const [earlier, later] = [
      services.find((s) => s.id !== about),
      services.find((s) => s.id === about),
    ];

    const typeOf = (s: Rec | undefined) => s?.values.workType as string;
    const book = async (type: string) =>
      bookVisit((await job(both, type, undefined, first.siteId)).jobId, type);
    await book(typeOf(earlier));
    expect((await cardOf(both))?.values).toMatchObject({
      step: steps["Service due"],
      status: "open",
      aboutId: later?.id,
    });
    const before = handed.length;
    await runFollowUpsDue({ db, integrations }, at());
    expect(handed.slice(before).filter((h) => h.body.includes("Hi Both"))).toHaveLength(1);
    await book(typeOf(later));
    expect((await cardOf(both))?.values.status).toBe("won");
  }, 120_000);

  it("a customer with more services due than the window has weeks has every one noted, longest due first", async () => {
    const landlord = await customer("Landlord", "yes");
    // Hot water is first in the types' own order; the gutters have been due for longer.
    const jobs: string[] = [];
    for (const [type, months, days] of [
      [gutters, 6, 20],
      [hotWater, 12, 12],
      [hotWater, 12, 10],
      [gutters, 6, 1],
    ] as const) {
      jobs.push((await job(landlord, type, ago(months, days))).jobId);
    }
    const order: unknown[] = [];
    for (const due of jobs) {
      await daily();
      const made = await list("jobs.service", "customer", landlord);
      order.push(made.find((s) => !order.includes(s.values.job))?.values.job);
      expect(order.at(-1)).toBe(due);
      // Nine days on: what is left has been due nine days longer, past the window in the end.
      await rawSql.run(
        "UPDATE x_jobs_job SET closed_at = closed_at - interval '9 days' WHERE customer = ?",
        landlord,
      );
      await rawSql.run(
        "UPDATE x_jobs_service SET created_at = created_at - interval '9 days', due_on = due_on - 9 WHERE customer = ?",
        landlord,
      );
    }
    // Work due before any of them, and long ago, is never called back.
    await job(landlord, hotWater, ago(20));
    await daily();
    expect(await list("jobs.service", "customer", landlord)).toHaveLength(4);
  }, 120_000);

  it("a service marked not needed sends no reminder", async () => {
    const trashed = await customer("Trashed", "yes");
    const marked = await customer("Marked", "yes");
    await job(trashed, hotWater, ago(12, 1));
    await job(marked, hotWater, ago(12, 1));
    await daily();
    expect((await followUps(trashed)).map((f) => f.status)).toEqual(["due"]);
    await drop(trashed);
    const [service] = await list("jobs.service", "customer", marked);
    await run("record.update", {
      object: "jobs.service",
      id: service?.id,
      values: { state: "notNeeded" },
    });
    const before = handed.length;
    await runFollowUpsDue({ db, integrations }, at());
    expect(handed.slice(before).filter((h) => /Hi (Trashed|Marked)/.test(h.body))).toEqual([]);
    for (const p of [trashed, marked]) {
      expect(await followUps(p)).toEqual([
        { status: "not_sent", reason: "missing_detail", detail: "Service due marked Not needed" },
      ]);
    }
  }, 120_000);
});
