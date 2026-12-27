// Stage 174 (ADRs 2340, 2342, 2343 and 2345): what a one to one's cancel costs in steps, a free one
// from the business, two people, and a coach clients pay directly, in the real host and sandbox. The
// tools ask; every rule is the host's. The steps to the minute, on a clock of the test's own, are
// core's cancel-steps.test.ts.
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { run } from "./helpers.ts";
import {
  APPT,
  as,
  at,
  book,
  call,
  DAY,
  get,
  iso,
  left,
  member,
  newCoach,
  newOneToOne,
  passFor,
  setUp,
  staff,
} from "./one-to-one-fixture.ts";

let putBack: () => Promise<void>;
beforeAll(async () => {
  putBack = await setUp();
}, 120_000);
afterAll(() => putBack());

/** Free until 24 hours before, then half, then the session from 4 hours before. */
const THREE_STEPS = {
  lateMinutes: 1_440,
  cancel: { costs: "share", share: 50, steps: [{ minutes: 240, costs: "uses" }] },
};

describe("what a cancel costs", () => {
  it("costs nothing, then half, then all of it, said first and charged as said", async () => {
    const coach = await newCoach();
    const serviceId = await newOneToOne([coach], THREE_STEPS);
    const who = await member("steps");
    const cost = async (hours: number) => {
      const made = await book(who, serviceId, at(0, hours), { payThere: true });
      expect(made).toMatchObject({ result: "booked" });
      const said = await call("cancelOneToOne", { appointmentId: made.appointmentId }, as(who));
      return { id: made.appointmentId as string, said };
    };
    const early = await cost(30);
    expect(early.said).toMatchObject({ result: "preview", late: false, now: { cost: "free" } });
    const middle = await cost(10);
    expect(middle.said).toMatchObject({ late: true, now: { cost: "part", charge: 35 } });
    expect(middle.said.message).toContain("$35");
    const last = await cost(2);
    expect(last.said).toMatchObject({ late: true, now: { cost: "uses", charge: null }, owes: 70 });

    // Told one thing, it is not cancelled for another.
    const other = await call(
      "cancelOneToOne",
      { appointmentId: middle.id, confirm: true, expect: "late", charge: 20 },
      as(who),
    );
    expect(other).toMatchObject({ result: "refused", reason: "late_now" });
    const done = await call(
      "cancelOneToOne",
      { appointmentId: middle.id, confirm: true, expect: "late", charge: 35 },
      as(who),
    );
    expect(done).toMatchObject({ result: "cancelled", now: { charge: 35 } });
    expect((await get(APPT, middle.id)).state).toBe("late_cancelled");
  });

  it("one paid for at the desk is kept in a step that costs part, said and done alike", async () => {
    const coach = await newCoach();
    const serviceId = await newOneToOne([coach], THREE_STEPS);
    const who = await member("desk");
    const paid = async (hours: number) => {
      const made = await call("bookAppointment", {
        personId: who.personId,
        serviceId,
        startsAt: iso(at(0, hours)),
        staffMemberId: coach.id,
        paidAtDesk: true,
      });
      return made.appointmentId as string;
    };
    const cancel = (appointmentId: string, input = {}) =>
      call("cancelOneToOne", { appointmentId, ...input }, as(who));
    const early = await cancel(await paid(30));
    expect(early).toMatchObject({ late: false, now: { cost: "free" } });
    const middle = await paid(10);
    const said = await cancel(middle);
    // Half can't be taken from money the business holds outside the app: nobody is told it is.
    expect(said).toMatchObject({ late: true, now: { cost: "uses", charge: null } });
    expect(said.message).toContain("The payment is kept.");
    expect(said.message).not.toContain("still to pay");
    expect(await cancel(middle, { confirm: true, expect: "late" })).toMatchObject({
      result: "cancelled",
      now: { cost: "uses", charge: null },
    });
    expect((await get(APPT, middle)).state).toBe("late_cancelled");
  });

  it("can only be moved in between, and a move is still free then", async () => {
    const coach = await newCoach();
    const serviceId = await newOneToOne([coach], {
      lateMinutes: 1_440,
      cancel: { costs: "no", steps: [{ minutes: 240, costs: "uses" }], moveMinutes: 240 },
    });
    const who = await member("moves");
    const made = await book(who, serviceId, at(0, 10), { payThere: true });
    const asked = await call(
      "cancelOneToOne",
      { appointmentId: made.appointmentId, confirm: true },
      as(who),
    );
    expect(asked).toMatchObject({ result: "refused", reason: "move_only" });
    const moved = await call(
      "moveOneToOne",
      { appointmentId: made.appointmentId, startsAt: iso(at(3)) },
      as(who),
    );
    expect(moved.result).toBe("booked");
    expect((await get(APPT, made.appointmentId)).state).toBe("moved");
  });

  it("is free until a time of day, the day before", async () => {
    const coach = await newCoach();
    const serviceId = await newOneToOne([coach], {
      cancel: { at: 1_020, days: 1, costs: "amount", amount: 25 },
    });
    const who = await member("clock");
    const start = at(4);
    const made = await book(who, serviceId, start, { payThere: true });
    const said = await call("cancelOneToOne", { appointmentId: made.appointmentId }, as(who));
    const zone = String((await get(APPT, made.appointmentId)).timezone);
    const shown = new Intl.DateTimeFormat("en-GB", {
      timeZone: zone,
      hour: "2-digit",
      minute: "2-digit",
    }).format(new Date(said.freeUntil));
    expect(shown).toBe("17:00");
    expect(start - Date.parse(said.freeUntil)).toBeLessThan(2 * DAY);
  });
});

describe("when the business cancels late", () => {
  it("gives the session back, and a free one the client can book with", async () => {
    const coach = await newCoach();
    const serviceId = await newOneToOne([coach], { freeOnUs: true, payThere: false });
    const who = await member("free");
    const pass = await passFor(who.personId, 3);
    const early = await book(who, serviceId, at(5));
    const late = await book(who, serviceId, at(0, 5));
    expect(await left(pass)).toBe(1);
    const byUs = (appointmentId: string) =>
      call("cancelAppointmentByUs", { appointmentId, reason: "The coach is ill" });
    // In good time: only the session comes back.
    expect(await byUs(early.appointmentId)).toMatchObject({ freeSessionId: null });
    const gift = (await byUs(late.appointmentId)).freeSessionId as string;
    expect(gift).toBeTruthy();
    expect(await left(pass)).toBe(3);
    const next = await book(who, serviceId, at(6), { holderId: gift });
    expect(next.result).toBe("booked");
    expect(await left(pass)).toBe(3);
    const again = await book(who, serviceId, at(7), { holderId: gift });
    expect(again).toMatchObject({ result: "refused", reason: "nothing_pays" });
  });
});

describe("for two", () => {
  it("is not booked by one when it is only for two, by the app or by staff", async () => {
    const coach = await newCoach();
    const serviceId = await newOneToOne([coach], {
      forTwo: "only",
      pairSplit: true,
      lengths: [{ minutes: 60, price: 120, each: 90 }],
    });
    const who = await member("duet");
    const alone = await book(who, serviceId, at(3), { payThere: true });
    expect(alone).toMatchObject({ result: "refused", reason: "second_person" });
    const desk = await call("bookAppointment", {
      serviceId,
      personId: who.personId,
      staffMemberId: coach.id,
      startsAt: iso(at(3)),
      paidAtDesk: true,
    });
    expect(desk).toMatchObject({ result: "refused", reason: "second_person" });
    await passFor(who.personId);
    await expect(
      run(
        "record.create",
        {
          object: APPT,
          values: {
            service: serviceId,
            person: who.personId,
            staffMember: coach.id,
            startsAt: iso(at(3)),
            endsAt: iso(at(3, 1)),
          },
        },
        staff(),
      ),
    ).rejects.toMatchObject({ details: { rule: "state_requires_one" } });

    const both = await book(who, serviceId, at(3), {
      payThere: true,
      second: { name: "Sam", split: true },
    });
    expect(both).toMatchObject({ result: "booked", owes: 90 });
    expect(await get(APPT, both.appointmentId)).toMatchObject({
      secondName: "Sam",
      secondOwes: 90,
    });
    const paid = await call("oneToOnePaid", { appointmentId: both.appointmentId, second: true });
    expect(paid.result).toBe("saved");
    const kept = await get(APPT, both.appointmentId);
    expect(kept.secondPaidAt).toBeTruthy();
    expect(kept.paidAt).toBeNull();
  });

  it("only takes somebody of their own family by id", async () => {
    const coach = await newCoach();
    const serviceId = await newOneToOne([coach], { forTwo: "may" });
    const [who, stranger] = [await member("two"), await member("stranger")];
    const refused = await book(who, serviceId, at(3), {
      payThere: true,
      second: { personId: stranger.personId },
    });
    expect(refused).toMatchObject({ result: "refused", reason: "second_person" });
  });
});

describe("a coach clients pay directly", () => {
  it("takes no pass and nothing at the desk", async () => {
    const coach = await newCoach({ paysDirect: true });
    const serviceId = await newOneToOne([coach], { payThere: false });
    const who = await member("direct");
    const pass = await passFor(who.personId);
    expect(await book(who, serviceId, at(3))).toMatchObject({ reason: "nothing_pays" });
    const made = await book(who, serviceId, at(3), { payThere: true });
    expect(made).toMatchObject({ result: "booked", owes: 70 });
    expect((await get(APPT, made.appointmentId)).direct).toBe(true);
    expect(await left(pass)).toBe(10);
    expect(await call("oneToOnePaid", { appointmentId: made.appointmentId })).toMatchObject({
      result: "refused",
    });
  });
});
