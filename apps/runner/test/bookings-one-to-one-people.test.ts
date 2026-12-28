// Stage 174 (ADRs 2341, 2344 and 2346): the same time every week, stand-ins for a coach who is away,
// asking about a coach, and regular reviews, in the real host and sandbox. The tools ask; every rule
// is the host's.
import { env } from "@composable-os/db/testing/env";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { runAutomationCron } from "../src/automations/schedule.ts";
import { rawSql } from "./database.ts";
import { run, unique } from "./helpers.ts";
import { waitWithJobs } from "./jobs.ts";
import {
  type Answer,
  APPT,
  as,
  asCoach,
  at,
  away,
  book,
  call,
  create,
  DAY,
  dateOf,
  get,
  HOUR,
  iso,
  left,
  list,
  member,
  membershipFor,
  newCoach,
  newOneToOne,
  passFor,
  setUp,
  staff,
  WEEKLY,
} from "./one-to-one-fixture.ts";

const SOON = { timeout: 30_000, interval: 200 };
let putBack: () => Promise<void>;
beforeAll(async () => {
  putBack = await setUp(["rostering"]);
}, 120_000);
afterAll(() => putBack());

describe("the same time every week", { timeout: 60_000 }, () => {
  it("books each week as it opens, leaves out the coach's holiday and says so", async () => {
    const coach = await newCoach();
    const serviceId = await newOneToOne([coach], { payThere: false, opensDays: 28 });
    const who = await member("weekly");
    const pass = await passFor(who.personId, 10);
    const start = at(1);
    const first = await book(who, serviceId, start);
    // Away in the second week to come.
    await away(coach, start + 14 * DAY - HOUR, start + 14 * DAY + 5 * HOUR);
    const held = await call(
      "coachHoldWeekly",
      { appointmentId: first.appointmentId },
      asCoach(coach),
    );
    expect(held).toMatchObject({
      result: "held",
      booked: 2,
      missed: [{ date: dateOf(start + 14 * DAY), reason: "away" }],
    });
    const weeks = (await list(APPT, "weekly", held.weeklyId)).map((a) => a.values.startsAt).sort();
    expect(weeks).toEqual([iso(start + 7 * DAY), iso(start + 21 * DAY)]);
    expect(await left(pass)).toBe(7);

    // The client reads what is theirs, and the week that is not booked with why.
    const mine = await call("myWeeklyTimes", {}, as(who));
    expect(mine.times).toMatchObject([
      { id: held.weeklyId, holding: true, missed: [{ reason: "away" }] },
    ]);
    const other = await member("other");
    expect((await call("myWeeklyTimes", {}, as(other))).times).toEqual([]);

    // Beyond what is booked, nobody else is offered the time or can take it: only they are.
    const later = start + 28 * DAY;
    await run(
      "record.update",
      { object: "bookings.service", id: serviceId, values: { opensDays: 40, payThere: true } },
      staff(),
    );
    expect(
      await book(other, serviceId, later, { staffMemberId: coach.id, payThere: true }),
    ).toMatchObject({ result: "refused" });
    const free = await call("oneToOneTimes", { serviceId, from: iso(later - HOUR) }, as(other));
    expect(free.days.flatMap((d: Answer) => d.times.map((t: Answer) => t.startsAt))).not.toContain(
      iso(later),
    );

    // The hourly run books the week that has opened since, once however often it runs.
    const tick = new Date();
    tick.setUTCMinutes(7, 0, 0);
    await runAutomationCron(env, tick);
    await waitWithJobs(
      async () => expect(await list(APPT, "weekly", held.weeklyId)).toHaveLength(4),
      {
        timeout: 30_000,
        interval: 200,
      },
    );
    await runAutomationCron(env, new Date(tick.getTime() + HOUR));
    await waitWithJobs(async () => {
      const runs = await rawSql.all<{ status: string }>(
        "SELECT status FROM core_automation_runs WHERE automation_id = 'bookings.weeklyTimesBooked'",
      );
      expect(runs.map((r) => r.status)).toEqual(["completed", "completed"]);
    }, SOON);
    expect(await list(APPT, "weekly", held.weeklyId)).toHaveLength(4);
    expect(await list("bookings.weeklymiss", "weekly", held.weeklyId)).toHaveLength(1);

    // Stopped by them: others can have the time, and what is booked stays.
    expect(await call("stopWeeklyTime", { weeklyId: held.weeklyId }, as(other))).toMatchObject({
      reason: "not_found",
    });
    await call("stopWeeklyTime", { weeklyId: held.weeklyId }, as(who));
    expect((await get(WEEKLY, held.weeklyId)).state).toBe("ended");
    expect(await list(APPT, "weekly", held.weeklyId)).toHaveLength(4);
  });

  it("stops being kept when nothing pays, and is told once", async () => {
    const coach = await newCoach();
    const serviceId = await newOneToOne([coach], { payThere: false, opensDays: 28 });
    const who = await member("runs-out");
    await passFor(who.personId, 3);
    const first = await book(who, serviceId, at(1));
    const held = await call(
      "coachHoldWeekly",
      { appointmentId: first.appointmentId },
      asCoach(coach),
    );
    expect(held).toMatchObject({ booked: 2, missed: [{ reason: "nothing_pays" }] });
    expect(await get(WEEKLY, held.weeklyId)).toMatchObject({ state: "active", holding: false });
    const again = await call(
      "coachHoldWeekly",
      { appointmentId: first.appointmentId },
      asCoach(coach),
    );
    expect(again).toMatchObject({ result: "refused" });
    // A new pass: the week is booked by the next run.
    await passFor(who.personId, 3);
    const tick = new Date();
    tick.setUTCMinutes(7, 0, 0);
    await runAutomationCron(env, new Date(tick.getTime() + 2 * HOUR));
    await waitWithJobs(async () => {
      expect(await get(WEEKLY, held.weeklyId)).toMatchObject({ holding: true });
    }, SOON);
    expect(await list("bookings.weeklymiss", "weekly", held.weeklyId)).toHaveLength(1);
  });

  it("is told again when a new pass pays for one week and not the next", async () => {
    const coach = await newCoach();
    const serviceId = await newOneToOne([coach], { payThere: false, opensDays: 16 });
    const who = await member("one-more");
    await passFor(who.personId, 2);
    const first = await book(who, serviceId, at(1));
    const held = await call(
      "coachHoldWeekly",
      { appointmentId: first.appointmentId },
      asCoach(coach),
    );
    expect(held).toMatchObject({ booked: 1, missed: [{ reason: "nothing_pays" }] });
    // One more session, and one more week open than it pays for.
    await passFor(who.personId, 1);
    await run(
      "record.update",
      { object: "bookings.service", id: serviceId, values: { opensDays: 23 } },
      staff(),
    );
    const tick = new Date();
    tick.setUTCMinutes(7, 0, 0);
    await runAutomationCron(env, new Date(tick.getTime() + 8 * HOUR));
    await waitWithJobs(async () => {
      expect(await list("bookings.weeklymiss", "weekly", held.weeklyId)).toHaveLength(2);
    }, SOON);
    expect(await list(APPT, "weekly", held.weeklyId)).toHaveLength(2);
    expect(await get(WEEKLY, held.weeklyId)).toMatchObject({ holding: false, toldUnpaid: true });
  });

  it("never overlaps another the coach keeps, and may follow straight after", async () => {
    const coach = await newCoach();
    const soon = await newOneToOne([coach], { opensDays: 10 });
    const later = await newOneToOne([coach], {
      lengths: [{ minutes: 120, price: 70 }],
      opensDays: 60,
    });
    const [who, second, third] = [await member("has"), await member("over"), await member("next")];
    const start = at(1);
    const booked = async (person: typeof who, serviceId: string, startsAt: number) => {
      await passFor(person.personId);
      const made = await book(person, serviceId, startsAt);
      expect(made).toMatchObject({ result: "booked" });
      return made.appointmentId as string;
    };
    const hold = (appointmentId: string) =>
      call("coachHoldWeekly", { appointmentId }, asCoach(coach));
    const first = await booked(who, soon, start);
    // Booked for once before the first is kept, in a week the first has not reached: two hours that
    // run into it, and two that start as it ends.
    const over = await booked(second, later, start + 14 * DAY - HOUR);
    const next = await booked(third, later, start + 21 * DAY + HOUR);
    expect(await hold(first)).toMatchObject({ result: "held" });
    expect(await hold(over)).toMatchObject({ result: "refused", reason: "taken" });
    expect(await hold(next)).toMatchObject({ result: "held" });
  });

  it("costs what people on a plan pay, for a coach who is paid directly", async () => {
    const coach = await newCoach({ paysDirect: true });
    const serviceId = await newOneToOne([coach], {
      lengths: [{ minutes: 60, price: 70, memberPrice: 50 }],
      payThere: false,
      opensDays: 9,
    });
    const who = await member("on-a-plan");
    await membershipFor(who.personId);
    const first = await book(who, serviceId, at(1), { payThere: true });
    expect(first).toMatchObject({ result: "booked", owes: 50 });
    const held = await call(
      "coachHoldWeekly",
      { appointmentId: first.appointmentId },
      asCoach(coach),
    );
    expect(held).toMatchObject({ result: "held", booked: 1, missed: [] });
    await run(
      "record.update",
      { object: "bookings.service", id: serviceId, values: { opensDays: 16 } },
      staff(),
    );
    // The hourly run asks the host what they pay too.
    const tick = new Date();
    tick.setUTCMinutes(7, 0, 0);
    await runAutomationCron(env, new Date(tick.getTime() + 11 * HOUR));
    await waitWithJobs(async () => {
      expect(await list(APPT, "weekly", held.weeklyId)).toHaveLength(2);
    }, SOON);
    const weeks = await list(APPT, "weekly", held.weeklyId);
    expect(weeks.map((w) => [w.values.amount, w.values.direct])).toEqual([
      [50, true],
      [50, true],
    ]);
  });

  it("ends when the client pauses, and is kept through a pause where the coach says so", async () => {
    const coach = await newCoach();
    const serviceId = await newOneToOne([coach], { payThere: false, opensDays: 14 });
    // A membership that pays, paused once the time is theirs. The next run finds nothing that pays.
    const keeps = async (keepPaused: boolean, start: number) => {
      const who = await member(keepPaused ? "kept" : "paused");
      const membership = await membershipFor(who.personId);
      const first = await book(who, serviceId, start);
      expect(first.result).toBe("booked");
      const held = await call(
        "coachHoldWeekly",
        { appointmentId: first.appointmentId, keepPaused },
        asCoach(coach),
      );
      expect(held).toMatchObject({ result: "held", missed: [] });
      await membership.pause();
      return held.weeklyId as string;
    };
    const ends = await keeps(false, at(1));
    const stays = await keeps(true, at(1, 2));
    await run(
      "record.update",
      { object: "bookings.service", id: serviceId, values: { opensDays: 28 } },
      staff(),
    );
    const tick = new Date();
    tick.setUTCMinutes(7, 0, 0);
    await runAutomationCron(env, new Date(tick.getTime() + 5 * HOUR));
    await waitWithJobs(async () => {
      expect(await get(WEEKLY, ends)).toMatchObject({ state: "ended", endedFor: "paused" });
    }, SOON);
    // Nobody else gets the time that is kept, and no week of it is said to be missed.
    expect(await get(WEEKLY, stays)).toMatchObject({ state: "active", holding: true });
    expect(await list("bookings.weeklymiss", "weekly", stays)).toEqual([]);
  });

  it("is the coach's own to keep, only where the business lets them", async () => {
    const [coach, another] = [await newCoach(), await newCoach()];
    const serviceId = await newOneToOne([coach, another], { coachWeekly: false });
    const who = await member("off");
    const made = await book(who, serviceId, at(2), { staffMemberId: coach.id, payThere: true });
    const input = { appointmentId: made.appointmentId };
    expect(await call("coachHoldWeekly", input, asCoach(another))).toMatchObject({
      reason: "not_found",
    });
    expect(await call("coachHoldWeekly", input, asCoach(coach))).toMatchObject({
      reason: "not_offered",
    });
  });
});

describe("stand-ins", () => {
  it("offers only who is free and gives it, hands it over, and lets the client say no for free", async () => {
    const [tess, omar, busy, other] = [
      await newCoach(),
      await newCoach(),
      await newCoach(),
      await newCoach(),
    ];
    const serviceId = await newOneToOne([tess, omar, busy], { payThere: false });
    await newOneToOne([other]);
    const start = at(0, 6);
    const [who, second, elsewhere] = [
      await member("covered"),
      await member("declines"),
      await member("elsewhere"),
    ];
    const pass = await passFor(second.personId);
    await passFor(who.personId);
    await passFor(elsewhere.personId);
    const mine = await book(who, serviceId, start, { staffMemberId: tess.id });
    const theirs = await book(second, serviceId, start + 2 * HOUR, { staffMemberId: tess.id });
    await book(elsewhere, serviceId, start, { staffMemberId: busy.id });
    await away(tess, start - HOUR, start + 5 * HOUR);

    const needed = await call("coverNeeded", {});
    expect(needed.staffMembers).toContainEqual(
      expect.objectContaining({ id: tess.id, bookings: 2 }),
    );
    const cover = await call("coverBookings", {
      staffMemberId: tess.id,
      from: dateOf(start - DAY),
      to: dateOf(start + DAY),
    });
    const free = (id: string) =>
      cover.bookings.find((b: Answer) => b.id === id).free.map((f: Answer) => f.id);
    expect(free(mine.appointmentId)).toEqual([omar.id]);
    expect(free(theirs.appointmentId).sort()).toEqual([omar.id, busy.id].sort());

    // Sent anyway, one who is busy or does not give it is refused.
    for (const staffMemberId of [busy.id, other.id]) {
      const refused = await call("coverSave", {
        bookings: [{ appointmentId: mine.appointmentId, staffMemberId }],
      });
      expect(refused).toMatchObject({ covered: 0, left: [{ appointmentId: mine.appointmentId }] });
    }
    const saved = await call("coverSave", {
      bookings: [
        { appointmentId: mine.appointmentId, staffMemberId: omar.id },
        { appointmentId: theirs.appointmentId, staffMemberId: omar.id },
      ],
    });
    expect(saved).toMatchObject({ covered: 2, asked: 0, left: [] });
    expect(await get(APPT, mine.appointmentId)).toMatchObject({
      staffMember: omar.id,
      cover: "stand_in",
      coverFor: tess.id,
    });
    const told = await rawSql.all<{ title: string }>(
      "SELECT title FROM core_notifications WHERE user_id = ? AND title LIKE 'You are standing in%'",
      omar.user.id,
    );
    expect(told).toEqual([{ title: "You are standing in for 2 sessions" }]);

    // Handed back to the coach they booked, nobody stands in any more.
    await rawSql.run("DELETE FROM core_staff_away WHERE account_id = ?", tess.user.id);
    expect(
      await call("coverSave", {
        bookings: [{ appointmentId: mine.appointmentId, staffMemberId: tess.id }],
      }),
    ).toMatchObject({ covered: 1 });
    const back = await get(APPT, mine.appointmentId);
    expect(back.staffMember).toBe(tess.id);
    expect([back.cover ?? null, back.coverFor ?? null]).toEqual([null, null]);

    // Eight hours before it would have used the session: with a stand-in it does not.
    const said = await call("cancelOneToOne", { appointmentId: theirs.appointmentId }, as(second));
    expect(said).toMatchObject({ late: false, now: { cost: "free" } });
    await call(
      "cancelOneToOne",
      { appointmentId: theirs.appointmentId, confirm: true, expect: "free" },
      as(second),
    );
    expect(await left(pass)).toBe(10);
  });
});

describe("your coach", () => {
  it("is asked for, never shown to the coach it is about, and set by staff", async () => {
    const [tess, omar] = [await newCoach(), await newCoach()];
    const serviceId = await newOneToOne([tess, omar]);
    const who = await member("asks");
    const made = await book(who, serviceId, at(3), { staffMemberId: tess.id, payThere: true });
    const asked = await call(
      "askAboutCoach",
      { kind: "different", appointmentId: made.appointmentId, staffMemberId: omar.id },
      as(who),
    );
    expect(asked.result).toBe("asked");
    expect(await call("askAboutCoach", { kind: "different" }, as(who))).toMatchObject({
      reason: "taken",
    });
    const read = async () => (await call("coachAsks", {})).asks.map((a: Answer) => a.id);
    expect(await read()).toContain(asked.askId);
    // On Tess's own account the ask about her is counted and never shown, whatever her role is.
    const tessUser = async (userId: string) =>
      rawSql.run("UPDATE x_bookings_staffmember SET user_ = ? WHERE id = ?", userId, tess.id);
    await tessUser(staff().user?.id as string);
    const hers = await call("coachAsks", {});
    expect(hers.asks.map((a: Answer) => a.id)).not.toContain(asked.askId);
    expect(hers.hidden).toBe(1);
    await tessUser(tess.user.id);
    const answered = await call("answerCoachAsk", { askId: asked.askId, yes: true });
    expect(answered.result).toBe("answered");
    const mine = await call("myCoach", {}, as(who));
    expect(mine.people[0]).toMatchObject({ coach: { id: omar.id, name: omar.name }, asks: [] });
    // One who has left is no choice for the next person's coach.
    const choices = async () =>
      (await call("personCoach", { personId: who.personId })).choices.map((c: Answer) => c.id);
    expect(await choices()).toContain(tess.id);
    await rawSql.run("UPDATE x_bookings_staffmember SET active = false WHERE id = ?", tess.id);
    expect(await choices()).not.toContain(tess.id);
    const [other] = [await member("nosy")];
    expect((await call("myCoach", {}, as(other))).people[0].coach).toBeNull();
  });
});

describe("regular reviews", () => {
  it("says the week the next is due, for people on the plan alone", async () => {
    const coach = await newCoach();
    const plan = await create("memberships.plan", { title: unique("Coached ") });
    const serviceId = await newOneToOne([coach], { reviewWeeks: 5, reviewPlans: [plan] });
    expect((await get("bookings.service", serviceId)).reviewPlans).toEqual([plan]);
    const setup = await call("oneToOneSetup", {});
    expect(setup.plans.map((p: Answer) => p.id)).toContain(plan);
  });
});
