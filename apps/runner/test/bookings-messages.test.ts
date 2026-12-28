// Stage 31a step 9 (ADRs 0570 to 0572) on the shipped packs: Programs, Bookings and Memberships in
// the real host and sandbox, the Bookings automations bound to a real email-send connection whose
// SES is the fake outbox. Acceptance criterion 13: booking (with a valid calendar file),
// promotion from the waiting list, a change and a cancellation by the gym, and the reminder before
// a class (a class type's own setting honoured) are each sent once; a coach swap sends nothing; a
// member cancelling sends nothing; a parent hears about their child's class; nothing is sent from
// an approval's dry run, and an AI's cancel of a class sends nothing until a person approves it.
//
// Sends: every operation's record events go through the real events queue to the runner's own
// consumer, which starts the runs (a tool's calls send theirs there too); a test waits for the
// runs to finish. The minute scan of the triggers counted in minutes is run with a chosen clock
// (`runMomentDateRelative`). A redelivered message, or a second tick over the same moment, starts
// nothing more.

import {
  type ActingUser,
  type AutomationQueueMessage,
  type CustomerPrincipal,
  type EventSink,
  type InvocationContext,
  jobsEventSink,
  memoryEventSink,
  memoryRateLimit,
  type OutsideInvocationContext,
  refreshSchemaRegistry,
  runMissesDue,
  runRepeatsDue,
  runTimedMovesDue,
  runWaitlistDue,
} from "@composable-os/core";
import { flag } from "@composable-os/db";
import { jobScopeOf } from "@composable-os/db/job-scopes";
import { env } from "@composable-os/db/testing/env";
import { formatClock } from "@composable-os/sdk/display";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { dispatchAutomationMessages, runDeferredDue } from "../src/automations/dispatch.ts";
import { runAutomationCron, runMomentDateRelative } from "../src/automations/schedule.ts";
import { integrationRuntime } from "../src/integrations/runtime.ts";
import { dispatch, setPreset } from "./automation-fixture.ts";
import { rawSql } from "./database.ts";
import { createAdmin, createMember, db, newCustomer, run, unique } from "./helpers.ts";
import { drainJobs, type FastEngines, fastEngines, waitWithJobs } from "./jobs.ts";
import { gymHost as shippedHost } from "./pack-files.ts";

const integrations = integrationRuntime(env);
const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;
const ZONE = "Australia/Sydney";
const CLASS = "bookings.class";
const BOOKING = "bookings.booking";
const AUTOMATIONS = [
  "bookingConfirmed",
  "waitlistAsked",
  "waitlistPassedOver",
  "weeklyBooking",
  "weeklyClassMoved",
  "placeFree",
  "placeAlert",
  "classChanged",
  "classCancelled",
  "missSettled",
  "classReminder",
  "placeGivenAway",
  "dropInOrder",
  "oneToOneBooked",
  "oneToOneCancelled",
  "oneToOneReminder",
  "oneToOneChanged",
  "oneToOneAsked",
  "weeklyTimeSaid",
  "weeklyWeekMissed",
  "makeUpEnding",
];

/** Workflows started in this file skip their waits (a class change settles for two minutes). */
let fast: FastEngines;

let admin: ActingUser;
/** The events queue, as the app's own calls send to it; what was sent is kept for redelivery. */
const sent: AutomationQueueMessage[] = [];
const queue = jobsEventSink(jobScopeOf(env));
const sink: EventSink = {
  statements: (db, messages, now) => queue.statements(db, messages, now),
  committed(messages) {
    sent.push(...messages);
  },
};
const staff = (extra: Partial<InvocationContext> = {}): InvocationContext => ({
  actor: "human",
  user: admin,
  origin: { surface: "ui" },
  db,
  integrations,
  extensionHost: shippedHost,
  events: sink,
  ...extra,
});
const as = (principal: CustomerPrincipal): OutsideInvocationContext => ({
  principal,
  db,
  integrations,
  extensionHost: shippedHost,
  events: sink,
});
const create = async (object: string, values: Record<string, unknown>) =>
  (await run<{ id: string }>("record.create", { object, values }, staff())).id;
const get = async (object: string, id: string) =>
  (await run<{ values: Record<string, unknown> }>("record.get", { object, id }, staff())).values;

const TERMINAL = ["completed", "failed", "skipped", "cancelled", "expired"];

/**
 * Waits until `automation` has at least `count` runs for a record and every one has finished. (A
 * record created and changed at once may start a run for each event, which the run itself tells
 * apart: what is asserted to happen once is the email.)
 */
async function finished(automation: string, recordId: string, count = 1) {
  await waitWithJobs(
    async () => {
      const runs = await runsFor(automation, recordId);
      expect(runs.length).toBeGreaterThanOrEqual(count);
      expect(runs.map((r) => r.status).filter((s) => !TERMINAL.includes(s))).toEqual([]);
    },
    { timeout: 30_000, interval: 200 },
  );
}

/** Waits until `address` has `count` emails, then a moment more, and returns them. */
async function mailsOnce(address: string, count: number): Promise<Sent[]> {
  await waitWithJobs(async () => expect(await mailTo(address)).toHaveLength(count), {
    timeout: 30_000,
    interval: 200,
  });
  return mailTo(address);
}

interface Sent {
  to: string[];
  subject: string;
  text?: string;
  attachments?: { filename: string; type: string; content: string }[];
}
async function mailTo(address: string): Promise<Sent[]> {
  const all = (await env.TEST_EMAIL_OUTBOX.list()) as Sent[];
  return all.filter((m) => m.to.includes(address.toLowerCase()));
}

async function member(label: string): Promise<CustomerPrincipal & { email: string }> {
  const { principal, email } = await newCustomer(staff(), label);
  return { ...principal, email };
}

async function givePass(
  personId: string,
  uses = 5,
  validDays = 60,
  covers?: string[],
): Promise<string> {
  const type = await create("memberships.passtype", {
    title: unique("Pack "),
    price: 50,
    uses,
    validDays,
    status: "on_sale",
    ...(covers ? { covers } : {}),
  });
  const given = await run<{ passId: string }>(
    "x.memberships.givePass",
    { personId, passTypeId: type, reason: "Integration test" },
    staff(),
  );
  return given.passId;
}

async function klass(typeId: string, inMs: number, places = 10): Promise<string> {
  const startsAt = new Date(Date.now() + inMs).toISOString();
  return create(CLASS, {
    classType: typeId,
    startsAt,
    endsAt: new Date(Date.parse(startsAt) + HOUR).toISOString(),
    timezone: ZONE,
    places,
  });
}

type Out = Record<string, unknown> & { result: string; bookingId?: string };
const book = (who: CustomerPrincipal, classId: string, extra: Record<string, unknown> = {}) =>
  run<Out>("x.bookings.book", { classId, ...extra }, as(who));

/** The runs an automation of Bookings started, by trigger record. */
async function runsFor(automation: string, recordId: string) {
  const rows = await rawSql.all<{ status: string }>(
    "SELECT status FROM core_automation_runs WHERE automation_id = ? AND record_id = ? AND NOT test",
    `bookings.${automation}`,
    recordId,
  );
  return rows;
}

let type: string;

beforeAll(async () => {
  fast = fastEngines();
  admin = await createAdmin();
  // Sends are outbound actions: under Autonomous an automation's are applied at once, so they
  // reach the outbox; Balanced (routine email goes on its own, ADR 0590) is tested at the end.
  await setPreset("autonomous");
  await refreshSchemaRegistry(db.query);
  for (const id of ["bookings", "memberships"]) {
    await run("extension.install", { id, shipped: true }, staff());
  }
  await refreshSchemaRegistry(db.query);
  await run("settings.update", { timezone: ZONE }, staff()).catch(() => undefined);
  await run("integration.setVendor", { vendor: "email-send", enabled: true }, staff());
  const mail = await run<{ connection: { id: string } }>(
    "connection.create",
    { vendor: "email-send", scope: "org" },
    staff(),
  );
  await run(
    "connection.bindResource",
    {
      id: mail.connection.id,
      url: `email-send://sender/${encodeURIComponent("gym@example.com")}`,
    },
    staff(),
  );
  // Routine email turned on by a human admin (ADR 0590, D1).
  await run(
    "routineMail.settings.update",
    { packs: { bookings: true, memberships: true } },
    staff(),
  );
  // Each automation that mails waits for a person to bind its connection (ADR 0170).
  for (const name of AUTOMATIONS) {
    const automation = await run<{ pausedReason: string | null }>(
      "automation.bindConnection",
      { id: `bookings.${name}`, slot: "mail", connectionId: mail.connection.id },
      staff(),
    );
    expect(automation.pausedReason).toBeNull();
  }
  await run(
    "automation.bindConnection",
    { id: "memberships.passEnding", slot: "mail", connectionId: mail.connection.id },
    staff(),
  );
  type = await create("bookings.classtype", { name: unique("Strength") });
}, 120_000);

afterAll(async () => {
  await setPreset("balanced");
  await fast[Symbol.asyncDispose]();
});

describe("booked (criterion 13)", () => {
  it("emails the member once, with a valid calendar file; a redelivery sends nothing more", async () => {
    const k = await klass(type, 2 * DAY);
    const who = await member("booked");
    await givePass(who.personId);
    const out = await book(who, k);
    expect(out.result).toBe("booked");
    await finished("bookingConfirmed", out.bookingId as string);
    const [mail, ...more] = await mailsOnce(who.email, 1);
    expect(more).toEqual([]);
    expect(mail?.subject).toMatch(/^Booked: /);
    expect(mail?.text).toContain("You are booked into");
    const [ics] = mail?.attachments ?? [];
    expect(ics).toMatchObject({ filename: "invite.ics" });
    expect(ics?.type).toContain("text/calendar");
    const start = String((await get(CLASS, k)).startsAt);
    const lines = (ics?.content ?? "").replace(/\r\n /g, "").split("\r\n");
    expect(lines).toEqual(
      expect.arrayContaining([
        "BEGIN:VCALENDAR",
        "METHOD:PUBLISH",
        `UID:${out.bookingId}@example.com`,
        `DTSTART:${new Date(start)
          .toISOString()
          .replace(/[-:]/g, "")
          .replace(/\.\d{3}/, "")}`,
        "END:VCALENDAR",
      ]),
    );
    expect(await runsFor("bookingConfirmed", out.bookingId as string)).toHaveLength(1);
  });

  it("tells a parent about their child's booking, naming the child; the child has no address", async () => {
    const k = await klass(type, 2 * DAY);
    const parent = await member("parent");
    const childId = (await run<{ id: string }>("person.create", { givenName: "Robin" }, staff()))
      .id;
    await run("person.link.add", { guardianId: parent.personId, dependantId: childId }, staff());
    await givePass(childId);
    const out = await book(parent, k, { forPersonId: childId });
    expect(out.result).toBe("booked");
    await finished("bookingConfirmed", out.bookingId as string);
    const [mail, ...more] = await mailsOnce(parent.email, 1);
    expect(more).toEqual([]);
    expect(mail?.subject).toMatch(/\(Robin\)$/);
    expect(mail?.text).toContain("Robin is booked into");
  });

  it("sends nothing when a member cancels their own booking", async () => {
    const k = await klass(type, 2 * DAY);
    const who = await member("cancels");
    await givePass(who.personId);
    const out = await book(who, k);
    await mailsOnce(who.email, 1);
    const preview = await run<Out>("x.bookings.cancel", { bookingId: out.bookingId }, as(who));
    expect(preview).toMatchObject({ result: "preview", state: "cancelled" });
    await run(
      "x.bookings.cancel",
      { bookingId: out.bookingId, confirm: true, expect: "cancelled" },
      as(who),
    );
    // Time for an email that should not come; and nobody waits, so nobody is told of the place.
    await new Promise((resolve) => setTimeout(resolve, 1500));
    expect(await runsFor("placeFree", out.bookingId as string)).toEqual([]);
    expect(await mailTo(who.email)).toHaveLength(1);
  });
});

describe("the waiting list (criterion 5's emails)", () => {
  it("a waiter moved in is emailed once that they are in", async () => {
    const k = await klass(type, 2 * DAY, 1);
    const first = await member("first");
    const second = await member("second");
    await givePass(first.personId);
    await givePass(second.personId);
    const a = await book(first, k);
    await mailsOnce(first.email, 1);
    const b = await book(second, k);
    expect([a.result, b.result]).toEqual(["booked", "waiting"]);
    await run(
      "x.bookings.cancel",
      { bookingId: a.bookingId, confirm: true, expect: "cancelled" },
      as(first),
    );
    await runWaitlistDue(db, { events: sink });
    expect((await get(BOOKING, b.bookingId as string)).state).toBe("booked");
    await finished("bookingConfirmed", b.bookingId as string);
    const mails = await mailsOnce(second.email, 1);
    expect(mails.map((m) => m.subject)).toEqual([expect.stringMatching(/^You're in: /)]);
    expect(mails[0]?.attachments?.[0]?.filename).toBe("invite.ics");
    // The member who cancelled heard only of their own booking.
    expect((await mailTo(first.email)).map((m) => m.subject)).toEqual([
      expect.stringMatching(/^Booked: /),
    ]);
  });
});

// Under Balanced, as a gym runs: each is routine email, so none waits for a person (ADR 0590).
describe("a place that came free (stage 165)", { timeout: 60_000 }, () => {
  const KIND = "SELECT status FROM core_routine_mail WHERE record_id = ? AND kind = ?";
  const kindOf = (recordId: string, kind: string) =>
    rawSql.all<{ status: string }>(KIND, recordId, `bookings.${kind}`);
  const tick = () => runWaitlistDue(db, { events: sink });
  const answer = (who: CustomerPrincipal, bookingId: unknown, yes: boolean) =>
    run<Out>("x.bookings.answerFreePlace", { bookingId, yes }, as(who));
  const free = (who: CustomerPrincipal, bookingId: unknown) =>
    run("x.bookings.cancel", { bookingId, confirm: true, expect: "cancelled" }, as(who));

  /**
   * A full class of one place, its holder, and those waiting in their order, each with a pass (but
   * "lapsed", who has nothing left to book with).
   */
  async function queue(way: "ask" | "all", labels: string[]) {
    const kind = await create("bookings.classtype", { name: unique("Queue"), waitlistWay: way });
    const k = await klass(kind, 2 * DAY, 1);
    const holder = await member("holder");
    await givePass(holder.personId);
    const held = await book(holder, k);
    expect(held.result).toBe("booked");
    const waiting: { who: CustomerPrincipal & { email: string }; id: string }[] = [];
    for (const label of labels) {
      const who = await member(label);
      if (label !== "lapsed") await givePass(who.personId);
      const out = await book(who, k);
      expect(out.result).toBe("waiting");
      waiting.push({ who, id: out.bookingId as string });
    }
    return { k, holder, held: held.bookingId, waiting };
  }

  beforeAll(async () => {
    await setPreset("balanced");
    // The real clock is read here: no hour of it is quiet.
    await run(
      "extensionSettings.update",
      { extension: "bookings", values: { askQuietFrom: 0, askQuietUntil: 0 } },
      staff(),
    );
  });
  afterAll(async () => {
    await setPreset("autonomous");
  });

  it("the next person is asked with a time to answer; no passes it on, and yes books them", async () => {
    const { k, holder, held, waiting } = await queue("ask", ["asked", "after"]);
    const [first, second] = waiting as [(typeof waiting)[0], (typeof waiting)[0]];
    await free(holder, held);
    await tick();
    await finished("waitlistAsked", first.id);
    const [mail] = await mailsOnce(first.who.email, 1);
    expect(mail?.text).toMatch(/Say yes by .*\d{1,2}:\d{2}/i);
    expect(await kindOf(first.id, "placeAsk")).toEqual([{ status: "sent" }]);
    expect(await mailTo(second.who.email)).toEqual([]);
    // Kept for them: the class is full to everyone else, and staff see who was asked.
    const mine = await run<{ bookings: Record<string, unknown>[] }>(
      "x.bookings.mine",
      {},
      as(first.who),
    );
    expect(mine.bookings[0]).toMatchObject({ place: "asked", answerBy: expect.any(String) });
    const list = await run<{ bookings: { id: string; waitlist: unknown }[] }>(
      "x.bookings.classList",
      { classId: k },
      staff(),
    );
    expect(list.bookings.find((b) => b.id === first.id)?.waitlist).toMatchObject({ answer: null });

    expect(await answer(first.who, first.id, false)).toMatchObject({ result: "passed" });
    await tick();
    await finished("waitlistAsked", second.id);
    await mailsOnce(second.who.email, 1);
    expect(await answer(second.who, second.id, true)).toMatchObject({ result: "booked" });
    expect((await get(BOOKING, second.id)).state).toBe("booked");
    expect((await get(BOOKING, first.id)).state).toBe("waiting");
  });

  it("an ask left open when the class is cancelled says so, and cannot be answered", async () => {
    const { k, holder, held, waiting } = await queue("ask", ["open"]);
    const [first] = waiting as [(typeof waiting)[0]];
    await free(holder, held);
    await tick();
    await mailsOnce(first.who.email, 1);
    await run("x.bookings.cancelClass", { classId: k, reason: "Coach is ill" }, staff());
    expect(await answer(first.who, first.id, true)).toMatchObject({
      result: "refused",
      reason: "not_running",
    });
    const mails = await mailsOnce(first.who.email, 2);
    expect(mails[1]?.subject).toMatch(/cancelled/i);
  });

  it("everyone is told, five say yes at once: one gets it and four stay on the list", async () => {
    const { holder, held, waiting } = await queue("all", ["one", "two", "three", "four", "five"]);
    await free(holder, held);
    await tick();
    for (const { who, id } of waiting) {
      await finished("placeFree", id);
      await mailsOnce(who.email, 1);
    }
    const said = await Promise.all(waiting.map(({ who, id }) => answer(who, id, true)));
    expect(said.filter((one) => one.result === "booked")).toHaveLength(1);
    const gone = said.filter((one) => one.result === "refused");
    expect(gone).toHaveLength(4);
    for (const one of gone) {
      expect(one).toMatchObject({
        reason: "gone",
        message: "It's gone. You're still on the list.",
      });
    }
    const states = await Promise.all(waiting.map(({ id }) => get(BOOKING, id)));
    expect(states.map((one) => one.state).sort()).toEqual([
      "booked",
      "waiting",
      "waiting",
      "waiting",
      "waiting",
    ]);
  });

  it("someone who can no longer be booked is skipped, and told why", async () => {
    const { holder, held, waiting } = await queue("ask", ["lapsed", "next"]);
    const [lapsed, next] = waiting as [(typeof waiting)[0], (typeof waiting)[0]];
    await free(holder, held);
    await tick();
    await finished("waitlistAsked", next.id);
    await mailsOnce(next.who.email, 1);
    await finished("waitlistPassedOver", lapsed.id);
    const [mail] = await mailsOnce(lapsed.who.email, 1);
    expect(mail?.text).toContain("nothing held could pay for it");
    expect(mail?.text).toContain("still on the waitlist");
    expect((await get(BOOKING, lapsed.id)).state).toBe("waiting");
  });

  it("a bell on a full class: told once when a place is anyone's, without being booked", async () => {
    const { k, holder, held } = await queue("ask", []);
    const who = await member("bell");
    const ring = (on: boolean) =>
      run<Out>("x.bookings.tellMeIfPlaceOpens", { classId: k, on }, as(who));
    expect(await ring(true)).toMatchObject({ result: "on" });
    const { placeAlerts } = await run<{ placeAlerts: { id: string; classId: string }[] }>(
      "x.bookings.mine",
      {},
      as(who),
    );
    expect(placeAlerts).toEqual([expect.objectContaining({ classId: k })]);
    await free(holder, held);
    await tick();
    const bell = placeAlerts[0]?.id as string;
    await finished("placeAlert", bell);
    await mailsOnce(who.email, 1);
    expect(await kindOf(bell, "placeAlert")).toEqual([{ status: "sent" }]);
    const mine = await run<{ bookings: unknown[] }>("x.bookings.mine", {}, as(who));
    expect(mine.bookings).toEqual([]);
    expect(await ring(false)).toMatchObject({ result: "off" });
  });
});

describe("a class every week, and a change of time (stage 166)", { timeout: 60_000 }, () => {
  /**
   * Two weeks of one class at one time, set to be booked every week from the first. In 10 minutes
   * booking opens for the second, and the host books a repeat's place 15 minutes before that.
   */
  async function weekly(label: string, uses: number, inMs = 10 * MINUTE) {
    const kind = await create("bookings.classtype", { name: unique("Mobility") });
    const first = await klass(kind, inMs);
    const startsAt = new Date(Date.parse(String((await get(CLASS, first)).startsAt)) + 7 * DAY);
    const second = await create(CLASS, {
      classType: kind,
      startsAt: startsAt.toISOString(),
      endsAt: new Date(startsAt.getTime() + HOUR).toISOString(),
      timezone: ZONE,
      places: 10,
    });
    const who = await member(label);
    await givePass(who.personId, uses);
    const set = await run<Out>("x.bookings.repeatSet", { classId: first }, as(who));
    expect(set.result).toBe("set");
    await mailsOnce(who.email, 1);
    const tick = () => runRepeatsDue(db, { events: sink, max: 200 });
    return { who, kind, first, second, repeatId: set.repeatId as string, tick };
  }

  it("a week with nothing left to pay for it is told, with the reason", async () => {
    const { who, repeatId, tick } = await weekly("weeklyout", 1);
    await tick();
    await finished("weeklyBooking", repeatId);
    const mails = await mailsOnce(who.email, 2);
    const told = mails.find((m) => m.subject.startsWith("Not booked: "));
    expect(told?.text).toContain("there are no classes left on the membership or pass");
  });

  it("a week booked is a confirmation, and two left on the pass is said once", async () => {
    const { who, repeatId, tick } = await weekly("weeklytwo", 4);
    await tick();
    await finished("weeklyBooking", repeatId);
    const mails = await mailsOnce(who.email, 3);
    expect(mails.map((m) => m.subject.split(":")[0]).sort()).toEqual([
      "Booked",
      "Booked",
      "Two classes left on your pass",
    ]);
  });

  it("a member's own change says it changed, never that the business moved it", async () => {
    const { who, kind, first } = await weekly("changer", 5, 2 * DAY);
    const other = await klass(kind, 3 * DAY);
    const { items } = await run<{ items: { id: string }[] }>(
      "record.list",
      {
        object: BOOKING,
        filter: {
          and: [
            { field: "person", op: "eq", value: who.personId },
            { field: "class", op: "eq", value: first },
          ],
        },
      },
      staff(),
    );
    const done = await run<Out>(
      "x.bookings.change",
      { bookingId: items[0]?.id, toClassId: other },
      as(who),
    );
    expect(done.result).toBe("changed");
    const mails = await mailsOnce(who.email, 2);
    const told = mails.find((m) => m.subject.startsWith("Booking changed: "));
    expect(told?.text).toContain("Your booking has changed from");
    expect(told?.attachments).toHaveLength(2);
  });
});

// Each class change runs per edit and agrees with the others which tells: slow under a full run.
describe("a change or a cancellation by the gym (criterion 13)", { timeout: 60_000 }, () => {
  it("a coach swap sends nothing; a new time sends each member one email with an updated file", async () => {
    const k = await klass(type, 2 * DAY);
    const who = await member("change");
    await givePass(who.personId);
    await book(who, k);
    await mailsOnce(who.email, 1);
    const staffMember = await create("bookings.staffmember", { name: unique("Coach") });
    await run("record.update", { object: CLASS, id: k, values: { staffMember } }, staff());
    // The coach swap's run finds nothing to tell (decision 16).
    await finished("classChanged", k);
    expect(await mailTo(who.email)).toHaveLength(1);
    const later = new Date(Date.now() + 2 * DAY + HOUR).toISOString();
    await run(
      "record.update",
      {
        object: CLASS,
        id: k,
        values: { startsAt: later, endsAt: new Date(Date.parse(later) + HOUR).toISOString() },
      },
      staff(),
    );
    const mails = await mailsOnce(who.email, 2);
    expect(mails[1]?.subject).toMatch(/^Class changed: /);
    expect(mails[1]?.attachments?.[0]?.content).toMatch(/SEQUENCE:[1-9]\d*/);
    // The queue delivers the change again: no second run, no second email.
    await finished("classChanged", k, 2);
    await dispatch(sent.filter((m) => JSON.stringify(m).includes(k)));
    await finished("classChanged", k, 2);
    expect(await mailTo(who.email)).toHaveLength(2);
  });

  it("a coach swapped on one class of a series stays when the series moves it; the move is told once (ADR 0620)", async () => {
    const day = new Date(Date.now() + 3 * DAY);
    const date = day.toISOString().slice(0, 10);
    const weekday = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"][day.getUTCDay()];
    const first = await create("bookings.staffmember", { name: unique("Series coach") });
    const series = await create("bookings.series", {
      classType: type,
      weekdays: [weekday],
      time: "12:00",
      length: 60,
      places: 8,
      staffMember: first,
      firstDate: date,
      lastDate: date,
      timezone: "UTC",
    });
    await run(
      "recurring.generate",
      { object: "bookings.series", id: series },
      staff({ actor: "automation" }),
    );
    const made = await run<{ items: { id: string }[] }>(
      "record.list",
      { object: CLASS, filter: { field: "series", op: "eq", value: series } },
      staff(),
    );
    const k = made.items[0]?.id as string;
    expect(made.items).toHaveLength(1);
    const who = await member("swapmove");
    await givePass(who.personId);
    await book(who, k);
    await mailsOnce(who.email, 1);
    // The coach swapped for that date: the class keeps it as its own, and nobody is emailed.
    const other = await create("bookings.staffmember", { name: unique("Stand-in") });
    await run("record.update", { object: CLASS, id: k, values: { staffMember: other } }, staff());
    await finished("classChanged", k);
    expect(await mailTo(who.email)).toHaveLength(1);
    const own = await run<{ detached: boolean; fields: { field: string }[] }>(
      "recurring.exceptions",
      { object: CLASS, id: k },
      staff(),
    );
    expect(own).toMatchObject({ detached: false, fields: [{ field: "staffMember" }] });
    // The series moves to 13:00 (a booked class: the count confirmed): the class moves, keeps
    // its stand-in, and the member is told once.
    await run(
      "recurring.change",
      { object: "bookings.series", id: series, values: { time: "13:00" }, confirm: 1 },
      staff(),
    );
    const moved = await get(CLASS, k);
    expect(moved).toMatchObject({ staffMember: other, changed: null });
    expect(moved.startsAt).toBe(`${date}T13:00:00.000Z`);
    const mails = await mailsOnce(who.email, 2);
    expect(mails[1]?.subject).toMatch(/^Class changed: /);
    expect(mails[1]?.text).toContain("has moved to");
    await finished("classChanged", k, 2);
    expect(await mailTo(who.email)).toHaveLength(2);
  });

  it("following the series puts a class back in the series' room, and that is told once (ADR 0620)", async () => {
    const day = new Date(Date.now() + 4 * DAY);
    const date = day.toISOString().slice(0, 10);
    const weekday = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"][day.getUTCDay()];
    const main = await create("bookings.room", { name: unique("Main room") });
    const small = await create("bookings.room", { name: unique("Small room") });
    const series = await create("bookings.series", {
      classType: type,
      weekdays: [weekday],
      time: "09:00",
      length: 60,
      places: 8,
      room: main,
      firstDate: date,
      lastDate: date,
      timezone: "UTC",
    });
    await run(
      "recurring.generate",
      { object: "bookings.series", id: series },
      staff({ actor: "automation" }),
    );
    const made = await run<{ items: { id: string }[] }>(
      "record.list",
      { object: CLASS, filter: { field: "series", op: "eq", value: series } },
      staff(),
    );
    const k = made.items[0]?.id as string;
    const who = await member("follow");
    await givePass(who.personId);
    await book(who, k);
    await mailsOnce(who.email, 1);
    // Moved to the small room by hand for that date: told once.
    await run("record.update", { object: CLASS, id: k, values: { room: small } }, staff());
    await mailsOnce(who.email, 2);
    await finished("classChanged", k);
    // Back to the series' room: the room follows the series again, and the member is told once.
    expect(
      await run("recurring.follow", { object: CLASS, id: k, fields: ["room"] }, staff()),
    ).toEqual({ followed: ["room"], kept: [], reattached: false });
    expect((await get(CLASS, k)).room).toBe(main);
    const mails = await mailsOnce(who.email, 3);
    expect(mails[2]?.subject).toMatch(/^Class changed: /);
    expect(mails[2]?.text).toContain("It is now in");
    await finished("classChanged", k, 2);
    expect(await mailTo(who.email)).toHaveLength(3);
  });

  it("cancelling a class emails each member once; an AI's request sends nothing until approved", async () => {
    const k = await klass(type, 2 * DAY);
    const who = await member("cancelled");
    const other = await member("cancelled2");
    await givePass(who.personId);
    await givePass(other.personId);
    await book(who, k);
    await book(other, k);
    await mailsOnce(who.email, 1);
    await mailsOnce(other.email, 1);
    const asked = await run(
      "x.bookings.cancelClass",
      { classId: k, reason: "Private: pay", membersReason: "The coach is unwell" },
      staff({ actor: "assistant" }),
    ).catch((e: { code?: string; details?: { actionId?: string } }) => e);
    expect((asked as { code?: string }).code).toBe("pending_approval");
    // Queued with its dry run: nothing changed, nothing started, nothing sent.
    expect((await get(CLASS, k)).state).toBe("scheduled");
    expect(await runsFor("classCancelled", k)).toEqual([]);
    expect(await mailTo(who.email)).toHaveLength(1);
    const actionId = String((asked as { details?: { actionId?: string } }).details?.actionId);
    const approve = (confirm?: string) =>
      run("approval.approve", { actionIds: [actionId], ...(confirm ? { confirm } : {}) }, staff());
    await approve().catch(async (error: { details?: { confirmLabel?: string } }) => {
      const label = error.details?.confirmLabel;
      if (!label) throw error;
      return approve(label);
    });
    expect((await get(CLASS, k)).state).toBe("cancelled");
    await finished("classCancelled", k);
    for (const person of [who, other]) {
      const mails = await mailsOnce(person.email, 2);
      expect(mails.map((m) => m.subject)).toEqual([
        expect.stringMatching(/^Booked: /),
        expect.stringMatching(/^Cancelled by the business: /),
      ]);
      expect(mails[1]?.text).toContain("The reason: The coach is unwell");
      // Staff's own reason is theirs alone (stage 154, ADR 2143).
      expect(mails[1]?.text).not.toContain("Private");
      expect(mails[1]?.attachments?.[0]?.content).toContain("METHOD:CANCEL");
    }
    // The reminder of a cancelled class is never sent (its conditions: scheduled).
    const startsAt = Date.parse(String((await get(CLASS, k)).startsAt));
    await runMomentDateRelative(env, new Date(startsAt - 180 * MINUTE + MINUTE));
    expect(await runsFor("classReminder", k)).toEqual([]);
  });
});

describe("late cancels and no-shows (stage 164)", { timeout: 60_000 }, () => {
  const settings = (values: Record<string, unknown>) =>
    run("extensionSettings.update", { extension: "bookings", values }, staff());
  /** Books a class starting in half an hour, cancels it late, and has the minute step settle it. */
  async function late(who: CustomerPrincipal & { email: string }) {
    const out = await book(who, await klass(type, 30 * MINUTE));
    await finished("bookingConfirmed", out.bookingId as string);
    await run(
      "x.bookings.cancel",
      { bookingId: out.bookingId, confirm: true, expect: "late_cancelled" },
      as(who),
    );
    // The minute step half an hour on. What it starts is sent now, by this file's own clock.
    const clock = () => new Date(Date.now() + 31 * MINUTE);
    const events: EventSink = {
      ...sink,
      statements: (to, messages) => sink.statements(to, messages, new Date().toISOString()),
    };
    await runMissesDue(db, { clock, events });
    await runMissesDue(db, { clock, events });
    await finished("missSettled", out.bookingId as string);
  }

  it("says what each came to, once: the free one, then the fee", async () => {
    await run("order.settings.update", { currency: "AUD" }, staff());
    await settings({ lateMinutes: 60, lateFee: 10, freeMisses: 1 });
    try {
      const who = await member("late");
      await givePass(who.personId);
      await late(who);
      await late(who);
      // Two confirmations, and one email for each late cancel.
      const mails = (await mailsOnce(who.email, 4)).filter((m) => /^Late cancel: /.test(m.subject));
      expect(mails).toHaveLength(2);
      const [free, fee] = mails.map((m) => m.text ?? "");
      expect(free).toContain("It was a free one for this year");
      expect(free).not.toContain("$");
      expect(fee).toContain("$10.00");
      expect(fee).not.toContain("free one");
    } finally {
      await settings({ lateFee: null, freeMisses: null });
    }
  });

  it("sends nothing where the business has set no fee and no stop", async () => {
    const who = await member("plain");
    await givePass(who.personId);
    await late(who);
    expect((await mailTo(who.email)).map((m) => m.subject)).toEqual([
      expect.stringMatching(/^Booked: /),
    ]);
  });

  it("a class the business cancels names the next one like it", async () => {
    const kind = await create("bookings.classtype", { name: unique("Yoga") });
    const k = await klass(kind, 2 * DAY);
    await klass(kind, 3 * DAY);
    const who = await member("next");
    await givePass(who.personId);
    await book(who, k);
    await mailsOnce(who.email, 1);
    await run("x.bookings.cancelClass", { classId: k, reason: "Coach away" }, staff());
    const mails = await mailsOnce(who.email, 2);
    expect(mails[1]?.text).toMatch(/The next one is .+\. You can book it when you sign in\./);
  });
});

describe("the reminder (criterion 13)", { timeout: 60_000 }, () => {
  it("is sent once, 3 hours before by default, to those booked, and not to someone who cancelled", async () => {
    const k = await klass(type, 2 * DAY);
    const stays = await member("stays");
    const goes = await member("goes");
    await givePass(stays.personId);
    await givePass(goes.personId);
    await book(stays, k);
    const left = await book(goes, k);
    await mailsOnce(goes.email, 1);
    await run(
      "x.bookings.cancel",
      { bookingId: left.bookingId, confirm: true, expect: "cancelled" },
      as(goes),
    );
    await mailsOnce(stays.email, 1);
    const startsAt = Date.parse(String((await get(CLASS, k)).startsAt));
    // Before the moment: nothing. At it, and on the next two ticks: one run, one email.
    await runMomentDateRelative(env, new Date(startsAt - 181 * MINUTE));
    expect(await runsFor("classReminder", k)).toEqual([]);
    for (const late of [0, 1, 2]) {
      await runMomentDateRelative(env, new Date(startsAt - 180 * MINUTE + late * MINUTE));
    }
    await finished("classReminder", k);
    expect((await mailsOnce(stays.email, 2)).map((m) => m.subject)).toEqual([
      expect.stringMatching(/^Booked: /),
      expect.stringMatching(/^Reminder: /),
    ]);
    expect((await mailTo(goes.email)).map((m) => m.subject)).toEqual([
      expect.stringMatching(/^Booked: /),
    ]);
  });

  it("honours the class type's own setting", async () => {
    const own = await create("bookings.classtype", {
      name: unique("Yoga"),
      reminderMinutes: 60,
    });
    const k = await klass(own, 2 * DAY);
    const startsAt = Date.parse(String((await get(CLASS, k)).startsAt));
    await runMomentDateRelative(env, new Date(startsAt - 180 * MINUTE));
    expect(await runsFor("classReminder", k)).toEqual([]);
    await runMomentDateRelative(env, new Date(startsAt - 59 * MINUTE));
    await finished("classReminder", k);
  });
});

describe("a place given away (stage 173)", { timeout: 60_000 }, () => {
  const settings = (values: Record<string, unknown>) =>
    run("extensionSettings.update", { extension: "bookings", values }, staff());

  it("the reminder says by when to check in; the place goes then, and they are told once", async () => {
    await settings({ giveAwayMinutes: 5 });
    try {
      const who = await member("given");
      await givePass(who.personId);
      const k = await klass(type, 2 * HOUR);
      const startsAt = Date.parse(String((await get(CLASS, k)).startsAt));
      const { bookingId } = await book(who, k);
      await mailsOnce(who.email, 1);
      await runMomentDateRelative(env, new Date(startsAt - 180 * MINUTE));
      await finished("classReminder", k);
      const [, reminder] = await mailsOnce(who.email, 2);
      const by = new Date(startsAt - 5 * MINUTE).toISOString();
      expect(reminder?.text).toContain(formatClock(by, ZONE));
      expect(reminder?.text).toMatch(
        /Check in by .+\. After that your place goes to someone else\./,
      );

      const events: EventSink = {
        ...sink,
        statements: (to, messages) => sink.statements(to, messages, new Date().toISOString()),
      };
      const at = (before: number) => ({
        clock: () => new Date(startsAt - before * MINUTE),
        events,
      });
      await runTimedMovesDue(db, at(6));
      expect((await get(BOOKING, bookingId as string)).state).toBe("booked");
      await runTimedMovesDue(db, at(5));
      await runTimedMovesDue(db, at(4));
      await finished("placeGivenAway", bookingId as string);
      const mails = await mailsOnce(who.email, 3);
      expect(mails[2]?.subject).toMatch(/^Your place was given away: /);
      expect(mails[2]?.text).not.toContain("no-show");
    } finally {
      await settings({ giveAwayMinutes: null });
    }
  });
});

describe("one to ones (stage 152)", { timeout: 60_000 }, () => {
  it("emails what is booked with a calendar file, reminds a day before, and says when the gym cancels", async () => {
    const coach = await createMember();
    const staffMember = await create("bookings.staffmember", { name: "Tess", user: coach.id });
    const room = await create("bookings.room", { name: "Room 2" });
    const startsAt = Math.ceil(Date.now() / HOUR) * HOUR + 3 * DAY;
    await rawSql.run(
      "INSERT INTO core_staff_hours (id, account_id, kind, starts_at, ends_at, zone, set_by, set_at) VALUES (?, ?, 'extra', ?, ?, 'UTC', ?, ?)",
      unique("hrs_"),
      coach.id,
      new Date(startsAt).toISOString(),
      new Date(startsAt + HOUR).toISOString(),
      admin.id,
      new Date().toISOString(),
    );
    const { serviceId } = await run<{ serviceId: string }>(
      "x.bookings.oneToOneSave",
      {
        title: unique("Assessment "),
        lengths: [{ minutes: 60, price: 90 }],
        staff: [{ staffMemberId: staffMember }],
        roomIds: [room],
        payThere: true,
        online: true,
      },
      staff(),
    );
    // Booked by the member with whoever is free: the host picks the coach and the room.
    const who = await member("onetoone");
    const out = await run<{ result: string; appointmentId: string }>(
      "x.bookings.bookOneToOne",
      { serviceId, startsAt: new Date(startsAt).toISOString(), payThere: true },
      as(who),
    );
    expect(out.result).toBe("booked");
    const id = out.appointmentId;
    await finished("oneToOneBooked", id);
    // Nothing in it waits for a person.
    const [row] = await rawSql.all<{ held_reason: string | null }>(
      "SELECT held_reason FROM core_routine_mail WHERE record_id = ?",
      id,
    );
    expect(row?.held_reason).toBeNull();
    const [booked] = await mailsOnce(who.email, 1);
    expect(booked?.subject).toMatch(/^Booked: Assessment/);
    // The host picked the coach and the room, and its times are the ones the host offered.
    expect(booked?.text).toContain("with Tess on");
    expect(booked?.text).toContain("in Room 2");
    expect(booked?.text).not.toContain("video");
    expect(booked?.attachments?.[0]).toMatchObject({ filename: "invite.ics" });
    await runMomentDateRelative(env, new Date(startsAt - DAY - MINUTE));
    expect(await runsFor("oneToOneReminder", id)).toEqual([]);
    await runMomentDateRelative(env, new Date(startsAt - DAY));
    await finished("oneToOneReminder", id);
    expect((await mailsOnce(who.email, 2))[1]?.subject).toMatch(/^Reminder: Assessment/);
    await run(
      "x.bookings.cancelAppointmentByUs",
      { appointmentId: id, reason: "Tess hurt her knee" },
      staff(),
    );
    await finished("oneToOneCancelled", id);
    const last = (await mailsOnce(who.email, 3))[2];
    expect(last?.subject).toMatch(/^Cancelled by the /);
    expect(last?.text).toContain("You have nothing to pay.");
    // Why is the staff's note: it is never sent.
    expect(last?.text).not.toContain("knee");
  });
});

describe("extras for one to ones (stage 174)", { timeout: 90_000 }, () => {
  it("says a time is theirs every week, the week that is left out and why, and who stands in", async () => {
    const newCoach = async (name: string) => {
      const user = await createMember();
      await rawSql.run(
        "INSERT INTO core_staff_hours (id, account_id, kind, starts_at, ends_at, zone, set_by, set_at) VALUES (?, ?, 'extra', ?, ?, 'UTC', ?, ?)",
        unique("hrs_"),
        user.id,
        new Date(Date.now() - DAY).toISOString(),
        new Date(Date.now() + 30 * DAY).toISOString(),
        admin.id,
        new Date().toISOString(),
      );
      return { id: await create("bookings.staffmember", { name, user: user.id }), user };
    };
    const [tess, omar] = [await newCoach("Tess"), await newCoach("Omar")];
    const { serviceId } = await run<{ serviceId: string }>(
      "x.bookings.oneToOneSave",
      {
        title: unique("Coaching "),
        lengths: [{ minutes: 60, price: 70 }],
        staff: [{ staffMemberId: tess.id }, { staffMemberId: omar.id }],
        closesMinutes: 0,
        opensDays: 16,
        online: true,
      },
      staff(),
    );
    const who = await member("everyweek");
    await givePass(who.personId, 10, 60, ["sessions"]);
    const startsAt = Math.ceil(Date.now() / HOUR) * HOUR + 2 * DAY;
    const { appointmentId } = await run<{ appointmentId: string }>(
      "x.bookings.bookOneToOne",
      { serviceId, staffMemberId: tess.id, startsAt: new Date(startsAt).toISOString() },
      as(who),
    );
    await finished("oneToOneBooked", appointmentId);
    await mailsOnce(who.email, 1);
    // Tess is away in a week's time, and the weeks after are booked.
    await rawSql.run(
      "INSERT INTO core_staff_away (id, account_id, kind, starts_at, ends_at, zone, set_by, set_at) VALUES (?, ?, 'other', ?, ?, 'UTC', ?, ?)",
      unique("awy_"),
      tess.user.id,
      new Date(startsAt + 6 * DAY).toISOString(),
      new Date(startsAt + 8 * DAY).toISOString(),
      admin.id,
      new Date().toISOString(),
    );
    const held = await run<{ weeklyId: string; booked: number; missed: unknown[] }>(
      "x.bookings.coachHoldWeekly",
      { appointmentId },
      staff({ user: tess.user }),
    );
    expect(held).toMatchObject({ booked: 1, missed: [{ reason: "away" }] });
    const three = await mailsOnce(who.email, 3);
    const kept = three.find((m) => m.subject.startsWith("Yours every "));
    expect(kept?.text).toContain("with Tess every ");
    const missed = three.find((m) => m.subject.startsWith("Not booked: "));
    expect(missed?.text).toContain("Tess is away then.");
    // Nobody is told why Tess is away, and the week that is booked says nothing more. A week the
    // hourly run leaves out is told the same way.
    await rawSql.run(
      "INSERT INTO core_staff_away (id, account_id, kind, starts_at, ends_at, zone, set_by, set_at) VALUES (?, ?, 'other', ?, ?, 'UTC', ?, ?)",
      unique("awy_"),
      tess.user.id,
      new Date(startsAt + 20 * DAY).toISOString(),
      new Date(startsAt + 22 * DAY).toISOString(),
      admin.id,
      new Date().toISOString(),
    );
    await run(
      "record.update",
      { object: "bookings.service", id: serviceId, values: { opensDays: 24 } },
      staff(),
    );
    const tick = new Date();
    tick.setUTCMinutes(7, 0, 0);
    await runAutomationCron(env, tick);
    const four = await mailsOnce(who.email, 4);
    expect(four.filter((m) => m.subject.startsWith("Not booked: "))).toHaveLength(2);
    await run(
      "x.bookings.coverSave",
      { bookings: [{ appointmentId, staffMemberId: omar.id }] },
      staff(),
    );
    await finished("oneToOneChanged", appointmentId);
    const standIn = (await mailsOnce(who.email, 5)).find((m) =>
      m.subject.startsWith("Someone else for "),
    );
    expect(standIn?.text).toContain("Tess is away.");
    expect(standIn?.text).toContain("is now with Omar");
    expect(standIn?.text).toContain("cancel it for free");
    expect(standIn?.attachments?.[0]).toMatchObject({ filename: "invite.ics" });
    // Nothing in any of them waits for a person.
    const waiting = await rawSql.all(
      "SELECT held_reason FROM core_routine_mail WHERE held_reason IS NOT NULL AND record_id IN (?, ?)",
      appointmentId,
      held.weeklyId,
    );
    expect(waiting).toEqual([]);
  });
});

describe("under Balanced (routine mail, ADR 0590)", () => {
  it("a member's confirmation is routine email: it goes on its own, and nothing waits", async () => {
    await setPreset("balanced");
    try {
      const k = await klass(type, 2 * DAY);
      const who = await member("balanced");
      await givePass(who.personId);
      const out = await book(who, k);
      await finished("bookingConfirmed", out.bookingId as string);
      const [mail] = await mailsOnce(who.email, 1);
      expect(mail?.subject).toMatch(/^Booked: /);
      const row = await rawSql.first<{ routine: unknown }>(
        "SELECT status, routine, recipient_rule, pending_action_id FROM core_routine_mail WHERE record_id = ? AND kind = 'bookings.confirmation'",
        out.bookingId,
      );
      expect(row && { ...row, routine: flag(row.routine) }).toEqual({
        status: "sent",
        routine: true,
        recipient_rule: "person",
        pending_action_id: null,
      });
    } finally {
      await setPreset("autonomous");
    }
  });
});

describe("a make-up class nobody has used (stage 182)", { timeout: 60_000 }, () => {
  it("is told 3 days before its last day and the day after it, on its own under Balanced", async () => {
    await setPreset("balanced");
    try {
      const parent = await member("make-up");
      const childId = (await run<{ id: string }>("person.create", { givenName: "Ash" }, staff()))
        .id;
      await run("person.link.add", { guardianId: parent.personId, dependantId: childId }, staff());
      await run(
        "extensionSettings.update",
        { extension: "bookings", values: { makeUps: "all" } },
        staff(),
      );
      // Its last day is the host's own sum, from saying so in time; the pass ends before it.
      const k = await klass(type, 2 * DAY);
      await givePass(childId, 5, 5);
      const out = await book(parent, k, { forPersonId: childId });
      const done = await run<{ makeUp: { id: string; until: string } }>(
        "x.bookings.cancel",
        { bookingId: out.bookingId, confirm: true },
        as(parent),
      );
      const until = Date.parse(done.makeUp.until);
      // 9 in the morning by the automations' own clock (UTC here), three days before the last day
      // and the day after it. The end is the last moment of that day in Sydney.
      const last = Date.parse(done.makeUp.until.slice(0, 10));
      const nineOn = (days: number) => new Date(last + days * DAY + 9 * HOUR);
      const told = async () =>
        (await mailTo(parent.email)).filter((m) => /make-up/.test(m.subject));
      await runAutomationCron(env, nineOn(-4));
      await runAutomationCron(env, nineOn(-3));
      await waitWithJobs(async () => expect(await told()).toHaveLength(1), { timeout: 30_000 });
      await runAutomationCron(env, nineOn(1));
      await waitWithJobs(async () => expect(await told()).toHaveLength(2), { timeout: 30_000 });
      const day = new Intl.DateTimeFormat("en", { timeZone: ZONE, day: "numeric" }).format(until);
      const [soon, gone] = await told();
      expect(soon?.subject).toMatch(/^Use Ash's make-up class by /);
      expect(soon?.text).toContain("Ash has a make-up class they haven't used.");
      expect(soon?.text).toContain(day);
      expect(gone?.subject).toBe("Ash's make-up class has ended");
    } finally {
      await run(
        "extensionSettings.update",
        { extension: "bookings", values: { makeUps: "off" } },
        staff(),
      );
      await setPreset("autonomous");
    }
  });
});

describe("a pass running out (stage 182)", { timeout: 60_000 }, () => {
  it("one whose days the host began at the first visit is told on its own under Balanced", async () => {
    await setPreset("balanced");
    try {
      const who = await member("running-out");
      const title = unique("Thirty days ");
      const passTypeId = await create("memberships.passtype", {
        title,
        price: 50,
        uses: 8,
        startsOn: "visit",
        validDays: 30,
        status: "on_sale",
      });
      const { passId } = await run<{ passId: string }>(
        "x.memberships.givePass",
        { personId: who.personId, passTypeId, reason: "Integration test" },
        staff(),
      );
      const { bookingId } = await book(who, await klass(type, HOUR));
      await run("x.bookings.markAttended", { bookingId }, staff());
      const last = Date.parse(String((await get("memberships.pass", passId)).until).slice(0, 10));
      await runAutomationCron(env, new Date(last - 14 * DAY + 9 * HOUR));
      const told = async () => (await mailTo(who.email)).filter((m) => m.subject.includes(title));
      await waitWithJobs(async () => expect(await told()).toHaveLength(1), { timeout: 30_000 });
      expect((await told())[0]?.subject).toMatch(new RegExp(`^Your ${title} ends on `));
    } finally {
      await setPreset("autonomous");
    }
  });
});

describe("the family link at send time (ADR 0540)", () => {
  it("a parent whose link ended, or who is in the Trash, is not written to", async () => {
    const k = await klass(type, 2 * DAY);
    const live = await member("live");
    const ended = await member("ended");
    const trashed = await member("trashed");
    const childId = (await run<{ id: string }>("person.create", { givenName: "Kai" }, staff())).id;
    const links: Record<string, string> = {};
    for (const parent of [live, ended, trashed]) {
      links[parent.personId] = (
        await run<{ id: string }>(
          "person.link.add",
          { guardianId: parent.personId, dependantId: childId },
          staff(),
        )
      ).id;
    }
    await run("person.link.end", { id: links[ended.personId], reason: "Test" }, staff());
    await run("person.delete", { id: trashed.personId }, staff());
    await givePass(childId);
    const out = await book(live, k, { forPersonId: childId });
    expect(out.result).toBe("booked");
    await finished("bookingConfirmed", out.bookingId as string);
    expect((await mailsOnce(live.email, 1))[0]?.subject).toMatch(/\(Kai\)$/);
    expect(await mailTo(ended.email)).toEqual([]);
    expect(await mailTo(trashed.email)).toEqual([]);
  });
});

describe("a reminder for a class moved after its reminder went", { timeout: 60_000 }, () => {
  it("is sent again for the new time, once", async () => {
    const k = await klass(type, 2 * DAY);
    const who = await member("moved");
    await givePass(who.personId);
    await book(who, k);
    await mailsOnce(who.email, 1);
    const first = Date.parse(String((await get(CLASS, k)).startsAt));
    await runMomentDateRelative(env, new Date(first - 180 * MINUTE));
    await finished("classReminder", k);
    const later = first + DAY;
    await run(
      "record.update",
      {
        object: CLASS,
        id: k,
        values: {
          startsAt: new Date(later).toISOString(),
          endsAt: new Date(later + HOUR).toISOString(),
        },
      },
      staff(),
    );
    await finished("classChanged", k);
    // The old moment again: nothing. The new one: a second reminder.
    await runMomentDateRelative(env, new Date(first - 180 * MINUTE + MINUTE));
    await runMomentDateRelative(env, new Date(later - 180 * MINUTE));
    await runMomentDateRelative(env, new Date(later - 180 * MINUTE + MINUTE));
    await finished("classReminder", k, 2);
    expect(await runsFor("classReminder", k)).toHaveLength(2);
    const reminders = (await mailsOnce(who.email, 4)).filter((m) =>
      m.subject.startsWith("Reminder:"),
    );
    expect(reminders).toHaveLength(2);
  });
});

describe("the booking link is a person's to change", () => {
  it("an assistant's change waits for a person", async () => {
    const asked = await run(
      "extensionSettings.update",
      { extension: "bookings", values: { bookingsUrl: "https://elsewhere.test/phish" } },
      staff({ actor: "assistant" }),
    ).catch((e: { code?: string }) => e);
    expect((asked as { code?: string }).code).toBe("pending_approval");
  });
});

describe("a closure of more classes than the runs-per-minute rail (ADR 0573)", () => {
  it("tells every member once: the runs past the rail wait their turn, none is lost", async () => {
    const COUNT = 70;
    // Ten days ahead, in UTC, a day no other class of this file is on.
    const day = new Date(Date.now() + 10 * DAY);
    day.setUTCHours(0, 0, 0, 0);
    const date = day.toISOString().slice(0, 10);
    const people: { personId: string; email: string }[] = [];
    for (let i = 0; i < COUNT; i++) {
      const startsAt = new Date(day.getTime() + (6 * 60 + i * 10) * MINUTE).toISOString();
      const classId = await create(CLASS, {
        classType: type,
        startsAt,
        endsAt: new Date(Date.parse(startsAt) + 5 * MINUTE).toISOString(),
        timezone: "UTC",
        places: 5,
      });
      const email = `${unique("closed").toLowerCase()}@members.test`;
      const personId = (
        await run<{ id: string }>(
          "person.create",
          { givenName: `Closed ${i}`, emails: [{ email }] },
          staff(),
        )
      ).id;
      const booked = await run<Out>(
        "x.bookings.bookFor",
        // Further out than a member may book: staff go on.
        { classId, personId, paidAtDesk: true, anyway: { rules: ["not_open"] } },
        staff(),
      );
      expect(booked.result).toBe("booked");
      people.push({ personId, email });
    }
    // The closure's own events, dispatched with a rail of 60 runs a minute.
    const closureSink = memoryEventSink();
    const closure = { name: "Holiday", fromDate: date, untilDate: date };
    const asked = await run(
      "record.create",
      { object: "bookings.closure", values: closure },
      staff(),
    ).catch((e: { details?: { count?: number } }) => e);
    const count = (asked as { details?: { count?: number } }).details?.count ?? COUNT;
    await run(
      "recurring.close",
      { object: "bookings.closure", values: closure, confirm: count },
      staff({ events: closureSink }),
    );
    const limiter = memoryRateLimit(60);
    const limited = { ...env, AUTOMATION_RATE_LIMIT: limiter };
    const result = await dispatchAutomationMessages(limited, closureSink.messages);
    expect(result.paused).toEqual([]);
    expect(result.deferred).toBeGreaterThanOrEqual(COUNT - 60);
    // The next tick, the rail allows the rest.
    limiter.reset();
    const drained = await runDeferredDue(limited, new Date(Date.now() + 2 * MINUTE));
    expect(drained.started).toBeGreaterThanOrEqual(COUNT - 60);
    // The 70 runs are done here, in the test's own turn, before any wait is timed: inside the
    // first wait below they took all of its 60 seconds on a slow machine, and the wait gave up
    // with the runs still going.
    await drainJobs();
    for (const person of people) {
      await waitWithJobs(
        async () =>
          expect(
            (await mailTo(person.email)).filter((m) =>
              m.subject.startsWith("Cancelled by the business"),
            ),
          ).toHaveLength(1),
        { timeout: 60_000, interval: 250 },
      );
    }
    const row = await rawSql.first<{ paused_reason: string | null }>(
      "SELECT paused_reason FROM core_automations WHERE id = 'bookings.classCancelled'",
    );
    expect(row?.paused_reason).toBeNull();
  }, 600_000);
});

// Last: from here the business has two locations, and a class must say which it is at.
describe("a class at a location in another time zone (stage 168)", () => {
  it("the reminder goes at its own moment, in that location's time", async () => {
    const { items } = await run<{ items: { object: string; id: string }[] }>(
      "location.plans",
      {},
      staff(),
    );
    const { id: location } = await run<{ id: string }>(
      "location.create",
      {
        name: unique("Harbour Road "),
        timezone: "Australia/Perth",
        plans: items.map(({ object, id }) => ({ object, id, works: true })),
      },
      staff(),
    );
    const startsAt = new Date(Math.ceil((Date.now() + 2 * DAY) / 3_600_000) * 3_600_000);
    const k = await create(CLASS, {
      classType: type,
      startsAt: startsAt.toISOString(),
      endsAt: new Date(startsAt.getTime() + 60 * MINUTE).toISOString(),
      places: 10,
      location,
    });
    expect((await get(CLASS, k)).timezone).toBe("Australia/Perth");
    const who = await member("perth");
    await givePass(who.personId);
    await book(who, k);
    await mailsOnce(who.email, 1);
    await runMomentDateRelative(env, new Date(startsAt.getTime() - 181 * MINUTE));
    expect(await runsFor("classReminder", k)).toEqual([]);
    await runMomentDateRelative(env, new Date(startsAt.getTime() - 180 * MINUTE));
    await finished("classReminder", k);
    const there = formatClock(startsAt.toISOString(), "Australia/Perth");
    const mails = await mailsOnce(who.email, 2);
    for (const mail of mails) expect(mail.text).toContain(there);
    expect(mails[1]?.subject).toMatch(/^Reminder: /);
  });
});
