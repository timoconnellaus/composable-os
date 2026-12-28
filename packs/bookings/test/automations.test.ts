// The Bookings messages (step 9) against the SDK's test host: each automation's declared trigger
// and conditions, and which routine email (ADR 0590) it asks the host for: the kind, the message,
// the booking it is about and the declared choices and flags it passes. Who it goes to (the
// booking's Person and their live guardians, a paid visitor's order address) and what it says are
// the host's, from the declaration (routine-mail.ts): tested on the real host in
// apps/runner/test/bookings-messages.test.ts and apps/runner/test/routine-mail.test.ts. The
// declaration's words are rendered here as the host renders them.
import { parseTemplate, type RoutineSendInput, renderTemplate } from "@composable-os/sdk";
import { createTestHost } from "@composable-os/sdk/testing";
import { describe, expect, it } from "vitest";
import { bookedKind, passedOverChoice, weeklyWord } from "../automations.ts";
import bookings from "../index.ts";
import { bookingsRoutineMail } from "../routine-mail.ts";

const HOUR = 3_600_000;
const inHours = (h: number) => new Date(Date.now() + h * HOUR).toISOString();

const CLASS = {
  id: "cls_1",
  title: "Strength",
  classType: "ct_1",
  startsAt: inHours(30),
  endsAt: inHours(31),
  timezone: "Australia/Sydney",
  room: "room_1",
  staffMember: "coach_1",
  state: "scheduled",
  places: 12,
};

function host(
  records: Record<string, Record<string, unknown>[]>,
  operations: Record<string, (input: Record<string, unknown>) => unknown> = {},
  routineMail?: (send: RoutineSendInput) => {
    sent: number;
    held: number;
    off: boolean;
    none: boolean;
  },
) {
  return createTestHost(bookings, {
    ...(routineMail ? { routineMail } : {}),
    records: {
      "bookings.room": [{ id: "room_1", name: "Studio A" }],
      "bookings.classtype": [{ id: "ct_1", name: "Strength" }],
      ...records,
    } as never,
    operations: {
      "extensionSettings.list": (input) => {
        // Only this extension's settings are asked for.
        expect(input).toEqual({ extension: "bookings" });
        return { items: [{ extension: "bookings", values: { promotionMinutes: 120 } }] };
      },
      // Nothing is given away or looked at before a class (stage 173).
      "state.ahead": () => ({ items: [] }),
      ...operations,
    },
  });
}

/** What the automation asked the host to send, without the step. */
const asked = (h: ReturnType<typeof host>) =>
  h.routineSends.map(({ step: _step, ...send }) => send);

const booking = (values: Record<string, unknown>) => ({
  id: "bkg_1",
  class: "cls_1",
  person: "per_ann",
  state: "booked",
  ...values,
});

describe("the manifest", () => {
  it("passes the contract with its automations and routine mail, and declares each trigger", () => {
    expect(createTestHost(bookings).issues).toEqual([]);
    const a = bookings.automations ?? {};
    expect(Object.keys(a).sort()).toEqual([
      "bookingConfirmed",
      "classCancelled",
      "classChanged",
      "classReminder",
      // Stage 154: somebody else takes the class, told only where the business chose to.
      "coachAsked",
      "coachChanged",
      // Stage 186: a coach wrote words for their page that somebody checks first.
      "coachWordsWaiting",
      "dropInOrder",
      // Stage 29 step 5: feedback after a class, by a personal link to a Forms form.
      "feedbackAfterClass",
      "makeUpEnding",
      "missSettled",
      "noAttendanceTaken",
      // Stage 152: one to ones.
      "oneToOneAsked",
      "oneToOneBooked",
      "oneToOneCancelled",
      "oneToOneChanged",
      "oneToOneReminder",
      // Stage 165: the bell on a full class, and somebody asked about a place.
      "placeAlert",
      "placeFree",
      // Stage 173: a place given away, and staff asked about a class with too few people.
      "placeGivenAway",
      // Stage 157: a place asked for, and staff said no.
      "placeRefused",
      // Stage 174: a regular review is due, and one was booked.
      "reviewBooked",
      "reviewsDue",
      // Stage 158: rooms.
      "roomBooked",
      "roomCancelled",
      "smallClassAsked",
      "waitlistAsked",
      "waitlistPassedOver",
      "weeklyBooking",
      "weeklyClassMoved",
      // Stage 174: a one to one the same time every week.
      "weeklyTimeSaid",
      "weeklyTimesBooked",
      "weeklyWeekMissed",
    ]);
    expect(Object.keys(bookings.routineMail ?? {}).sort()).toEqual([
      "cancellation",
      "change",
      "coachChange",
      "confirmation",
      "dropIn",
      "feedback",
      "makeUpEnding",
      "missed",
      "oneToOneCancellation",
      "oneToOneChange",
      "oneToOneConfirmation",
      "oneToOneMissed",
      "oneToOneReminder",
      "oneToOneWeekly",
      "placeAlert",
      "placeAnswer",
      "placeAsk",
      "placeGiven",
      "reminder",
      "roomCancellation",
      "roomConfirmation",
      "waitingList",
      "weekly",
    ]);
    expect(bookings.permissions?.modules).toContain("routine-mail");
    expect(a.classReminder?.trigger).toEqual({
      type: "dateRelative",
      object: "bookings.class",
      field: "startsAt",
      minutesBefore: { field: "classType.reminderMinutes", setting: "reminderMinutes" },
    });
    expect(a.classReminder?.conditions).toEqual({ field: "state", op: "eq", value: "scheduled" });
    expect(a.noAttendanceTaken?.trigger).toMatchObject({ field: "endsAt", minutesAfter: 60 });
    expect(a.classCancelled?.trigger).toMatchObject({
      type: "fieldChanged",
      field: "state",
      from: "scheduled",
      to: "cancelled",
      includeBulk: true,
    });
    // Every mail goes out from the one email-send connection a person binds; the staff notices
    // are in the app.
    const inApp = [
      "noAttendanceTaken",
      "smallClassAsked",
      "coachWordsWaiting",
      "coachAsked",
      "reviewBooked",
      "reviewsDue",
      // Books the weeks ahead; what it says goes out from the two after it.
      "weeklyTimesBooked",
    ];
    for (const [name, automation] of Object.entries(a)) {
      if (inApp.includes(name)) expect(automation.connections).toBeUndefined();
      else
        expect(automation.connections).toEqual([
          expect.objectContaining({ gatekeeper: "email-send" }),
        ]);
    }
    expect(bookings.settings?.reminderMinutes).toMatchObject({ default: 180, max: 2_880 });
    expect(bookings.settings?.bookingsUrl).toMatchObject({ personApproves: true });
    // The record triggers read their change: never coalesced with the record's other updates.
    expect(a.bookingConfirmed?.rails).toEqual({ debounceSeconds: 0 });
    expect(a.classChanged?.rails).toEqual({ debounceSeconds: 0 });
  });
});

describe("bookingConfirmed", () => {
  it("tells which booked message a change is, and none for a correction", () => {
    expect(bookedKind({ action: "created", diff: {} }, {})).toBe("booked");
    expect(bookedKind({ action: "created", diff: {} }, { movedFrom: "bkg_0" })).toBe("changed");
    expect(
      bookedKind({ action: "created", diff: {} }, { movedFrom: "bkg_0", bookedBy: "usr_1" }),
    ).toBe("moved");
    // Created waiting or held, and read after it was moved in or paid: its move's run tells it.
    expect(
      bookedKind({ action: "created", diff: {} }, { promotedAt: "2026-11-23T00:00:00Z" }),
    ).toBeNull();
    expect(bookedKind({ action: "created", diff: {} }, { dropInOrder: "ord_1" })).toBeNull();
    expect(
      bookedKind({ action: "created", diff: {} }, { movedFrom: "bkg_0", dropInOrder: "ord_1" }),
    ).toBe("changed");
    const moved = (before: string) => ({
      action: "updated",
      diff: { state: { before, after: "booked" } },
    });
    expect(bookedKind(moved("pending"), {})).toBe("paid");
    // The host moved them in; or they said yes to a place themselves, which is a booking.
    const promotedAt = "2026-11-23T00:00:00Z";
    expect(bookedKind(moved("waiting"), { promotedAt })).toBe("promoted");
    expect(bookedKind(moved("waiting"), { promotedAt, answer: "yes" })).toBe("booked");
    expect(bookedKind(moved("waiting"), {})).toBe("booked");
    expect(bookedKind(moved("attended"), {})).toBeNull();
    expect(
      bookedKind({ action: "updated", diff: { note: { before: null, after: "x" } } }, {}),
    ).toBeNull();
  });

  it("asks for the booking's confirmation once, naming the booking and nothing else", async () => {
    const h = host({ "bookings.class": [CLASS], "bookings.booking": [booking({})] });
    const run = await h.runAutomation("bookingConfirmed", {
      record: { object: "bookings.booking", id: "bkg_1" },
      change: { action: "created", diff: {} },
    });
    expect(run.matched).toBe(true);
    expect(run.undeclared).toEqual([]);
    expect(run.error).toBeNull();
    expect(asked(h)).toEqual([{ kind: "confirmation", record: "bkg_1", message: "booked" }]);
    expect(h.routineSends[0]?.step).toBe("send");
    expect(h.gatekeeperCalls).toEqual([]);
  });

  it("leaves telling a guest they are coming, or that it is off, to the host's own emails", async () => {
    const theirs = booking({ id: "bkg_g", person: "per_tom", guestOf: "per_ann" });
    const h = host({ "bookings.class": [CLASS], "bookings.booking": [theirs] });
    await h.runAutomation("bookingConfirmed", {
      record: { object: "bookings.booking", id: "bkg_g" },
      change: { action: "created", diff: {} },
    });
    expect(asked(h)).toEqual([]);
    const off = host({
      "bookings.class": [{ ...CLASS, state: "cancelled" }],
      "bookings.booking": [
        booking({ state: "cancelled_by_us" }),
        { ...theirs, state: "cancelled_by_us" },
      ],
    });
    await off.runAutomation("classCancelled", {
      record: { object: "bookings.class", id: "cls_1" },
      change: { action: "updated", diff: { state: { before: "scheduled", after: "cancelled" } } },
    });
    expect(asked(off).map((send) => send.record)).toEqual(["bkg_1"]);
  });

  it("reminds a guest in words that ask for no account", async () => {
    const h = host({
      "bookings.class": [CLASS],
      "bookings.booking": [booking({ id: "bkg_g", person: "per_tom", guestOf: "per_ann" })],
    });
    await h.runAutomation("classReminder", { record: { object: "bookings.class", id: "cls_1" } });
    expect(asked(h)).toEqual([{ kind: "reminder", record: "bkg_g", message: "guest" }]);
    for (const kind of ["change", "coachChange", "reminder"] as const) {
      const { guest } = bookingsRoutineMail[kind].messages;
      const all = JSON.stringify(guest);
      expect(all).not.toContain("sign in");
      expect(all).not.toContain("{link}");
    }
  });

  it("says a drop-in was paid, or a waiter moved in, and asks nothing for a correction", async () => {
    const records = {
      "bookings.class": [CLASS],
      "bookings.booking": [booking({ promotedAt: "2026-11-23T00:00:00Z" })],
    };
    for (const [before, message] of [
      ["pending", "paid"],
      ["waiting", "promoted"],
    ] as const) {
      const h = host(records);
      await h.runAutomation("bookingConfirmed", {
        record: { object: "bookings.booking", id: "bkg_1" },
        change: { action: "updated", diff: { state: { before, after: "booked" } } },
      });
      expect(asked(h)).toEqual([{ kind: "confirmation", record: "bkg_1", message }]);
    }
    const undone = host(records);
    await undone.runAutomation("bookingConfirmed", {
      record: { object: "bookings.booking", id: "bkg_1" },
      change: { action: "updated", diff: { state: { before: "attended", after: "booked" } } },
    });
    expect(undone.routineSends).toEqual([]);
  });

  it("the business cancels a room or a one to one: a card's money goes back to it, the desk's does not", async () => {
    const startsAt = new Date(Date.now() + 86_400_000).toISOString();
    const at = "2026-03-02T09:30:00.000Z";
    for (const [name, object, kind] of [
      ["roomCancelled", "bookings.roombooking", "roomCancellation"],
      ["oneToOneCancelled", "bookings.appointment", "oneToOneCancellation"],
    ] as const) {
      for (const [values, money] of [
        [{ paidOrder: "ord_1", paidAt: at, paidOtherwise: true }, "refund"],
        [{ paidAt: at, owes: true }, "paid"],
        // Held, and never paid for.
        [{ paidOrder: "ord_1", owes: true }, "unpaid"],
      ] as const) {
        const h = host({
          [object]: [
            { id: "one", person: "per_ann", state: "cancelled_by_us", startsAt, ...values },
          ],
        });
        const run = await h.runAutomation(name, {
          record: { object, id: "one" },
          change: {
            action: "updated",
            diff: { state: { before: "booked", after: "cancelled_by_us" } },
          },
        });
        expect(run.error).toBeNull();
        expect(h.routineSends.map((s) => [s.kind, s.values?.money])).toEqual([[kind, money]]);
      }
    }
  });

  it("does not run for a booking that is not booked, and asks nothing once it is not", async () => {
    const waiting = host({
      "bookings.class": [CLASS],
      "bookings.booking": [booking({ state: "waiting" })],
    });
    const run = await waiting.runAutomation("bookingConfirmed", {
      record: { object: "bookings.booking", id: "bkg_1" },
      change: { action: "created", diff: {} },
    });
    expect(run.matched).toBe(false);
    expect(waiting.routineSends).toEqual([]);
  });

  it("asks for a staff move's message (the host attaches both calendar files)", async () => {
    const h = host({
      "bookings.class": [CLASS],
      "bookings.booking": [booking({ movedFrom: "bkg_0", bookedBy: "usr_1" })],
    });
    await h.runAutomation("bookingConfirmed", {
      record: { object: "bookings.booking", id: "bkg_1" },
      change: { action: "created", diff: {} },
    });
    expect(asked(h)).toEqual([{ kind: "confirmation", record: "bkg_1", message: "moved" }]);
  });
});

describe("a class every week (stage 166)", () => {
  const repeat = (values: Record<string, unknown>) => ({
    id: "rpt_1",
    person: "per_ann",
    weekday: 2,
    minute: 1_050,
    state: "active",
    lastClass: "cls_1",
    lastAt: "2026-11-23T00:00:00Z",
    ...values,
  });
  /** `before` is the reason of the week before; the same one is not in the change at all. */
  const told = async (
    values: Record<string, unknown>,
    left: number | null = null,
    before: string | null = null,
  ) => {
    const reason = (values.lastReason as string | undefined) ?? null;
    const h = host(
      { "bookings.class": [CLASS], "bookings.repeat": [repeat(values)] },
      { "repeat.left": () => ({ left }) },
    );
    const run = await h.runAutomation(
      values.state === "asking" ? "weeklyClassMoved" : "weeklyBooking",
      {
        record: { object: "bookings.repeat", id: "rpt_1" },
        change: {
          action: "updated",
          diff:
            values.state === "asking"
              ? { state: { before: "active", after: "asking" } }
              : {
                  lastAt: { before: null, after: "2026-11-23T00:00:00Z" },
                  ...(reason === before ? {} : { lastReason: { before, after: reason } }),
                },
        },
      },
    );
    expect(run.undeclared).toEqual([]);
    return asked(h);
  };
  const weekly = (message: string, why = "other") => [
    { kind: "weekly", record: "rpt_1", message, values: { weekday: "tue", why } },
  ];

  it("a week not booked says why; the waitlist and a week moved have their own words", async () => {
    expect(await told({ lastReason: "no_uses_left" })).toEqual(weekly("notBooked", "noUsesLeft"));
    expect(await told({ lastReason: "limit_at_once" })).toEqual(weekly("notBooked", "limit"));
    expect(await told({ lastReason: "waiting" })).toEqual(weekly("waiting"));
    expect(await told({ lastReason: "class_moved" })).toEqual(weekly("movedOnce"));
  });

  it("nothing left, or nothing that covers it, is told once and not every week", async () => {
    const toldAfter = (before: string | null, lastReason: string) =>
      told({ lastReason }, null, before);
    expect(await toldAfter("no_uses_left", "no_uses_left")).toEqual([]);
    expect(await toldAfter("ended", "ended")).toEqual([]);
    // Another word for the same thing is not news either; another reason is.
    expect(await toldAfter("ended", "no_holder")).toEqual([]);
    expect(await toldAfter("no_uses_left", "ended")).toEqual(weekly("notBooked", "notCovered"));
    // A week that was booked clears the reason, so the next time is told.
    expect(await toldAfter(null, "no_uses_left")).toEqual(weekly("notBooked", "noUsesLeft"));
    // A full class is this week's news, every week.
    expect(await toldAfter("capacity", "capacity")).toEqual(weekly("notBooked", "full"));
  });

  it("a paused membership is not told every week, nor a week that was booked", async () => {
    expect(await told({ lastReason: "not_live" })).toEqual([]);
    expect(await told({}, null)).toEqual([]);
    expect(await told({}, 5)).toEqual([]);
  });

  it("says so when two are left on the pass that paid", async () => {
    expect(await told({}, 2)).toEqual(weekly("twoLeft"));
  });

  it("asks whether to follow a class whose time changed, and tells of one that is over", async () => {
    expect(await told({ state: "asking", newWeekday: 2, newMinute: 1_080 })).toEqual(
      weekly("newTime"),
    );
    expect(await told({ state: "asking" })).toEqual(weekly("over"));
  });
});

describe("the waitlist", () => {
  it("tells a waiter passed over why, in the declared words", async () => {
    expect(passedOverChoice("no_uses_left")).toBe("noUsesLeft");
    expect(passedOverChoice("ended")).toBe("notLive");
    expect(passedOverChoice("not_live")).toBe("notLive");
    expect(passedOverChoice("paused")).toBe("notLive");
    // Someone whose membership is paused that week is not written to every week about it.
    expect(weeklyWord("paused")).toBeNull();
    expect(passedOverChoice("not_covered")).toBe("notCovered");
    expect(passedOverChoice("anything else")).toBe("other");
    const h = host({
      "bookings.class": [CLASS],
      "bookings.booking": [booking({ state: "waiting", passedOverReason: "no_uses_left" })],
    });
    const run = await h.runAutomation("waitlistPassedOver", {
      record: { object: "bookings.booking", id: "bkg_1" },
      change: {
        action: "updated",
        diff: { passedOverReason: { before: null, after: "no_uses_left" } },
      },
    });
    expect(run.undeclared).toEqual([]);
    expect(asked(h)).toEqual([
      {
        kind: "waitingList",
        record: "bkg_1",
        message: "passedOver",
        values: { why: "noUsesLeft" },
      },
    ]);
  });

  it("says that the place went on to somebody asked who did not answer, and not why", async () => {
    const h = host({
      "bookings.class": [CLASS],
      "bookings.booking": [booking({ state: "waiting", passedOverReason: "no_answer" })],
    });
    await h.runAutomation("waitlistPassedOver", {
      record: { object: "bookings.booking", id: "bkg_1" },
      change: {
        action: "updated",
        diff: { passedOverReason: { before: null, after: "no_answer" } },
      },
    });
    expect(asked(h)).toEqual([{ kind: "waitingList", record: "bkg_1", message: "noAnswer" }]);
  });

  const askedNow = (values: Record<string, unknown>) => {
    const h = host({
      "bookings.class": [CLASS],
      "bookings.booking": [
        booking({ state: "waiting", askedAt: inHours(0), answerBy: inHours(1), ...values }),
      ],
    });
    return h
      .runAutomation("waitlistAsked", {
        record: { object: "bookings.booking", id: "bkg_1" },
        change: {
          action: "updated",
          diff: { askedAt: { before: null, after: inHours(0) } },
        },
      })
      .then((run) => ({ run, sends: asked(h) }));
  };

  it("asks the next person about a place, at once", async () => {
    const { run, sends } = await askedNow({});
    expect(run.undeclared).toEqual([]);
    expect(sends).toEqual([{ kind: "placeAsk", record: "bkg_1", message: "asked" }]);
    // Their time is running: no wait for more changes, and their phone's quiet hours do not hold it.
    expect(bookings.automations?.waitlistAsked?.rails).toEqual({ debounceSeconds: 0 });
    expect(bookingsRoutineMail.placeAsk).toMatchObject({ urgent: true, until: "answerBy" });
    // Nobody turns it off: without it, nobody could be asked.
    expect("essential" in bookingsRoutineMail.placeAsk).toBe(false);
  });

  it("asks nobody who has answered, whose time is up or who is not waiting", async () => {
    expect((await askedNow({ answer: "no" })).sends).toEqual([]);
    expect((await askedNow({ answerBy: inHours(-1) })).sends).toEqual([]);
    expect((await askedNow({ state: "cancelled_by_us" })).sends).toEqual([]);
  });

  const told = (
    automation: "placeFree" | "placeAlert",
    {
      state = "waiting",
      active = true,
      startsIn = 1,
      available = 1 as number | null,
      classState = "scheduled",
    } = {},
  ) => {
    const object = automation === "placeFree" ? "bookings.booking" : "bookings.placebell";
    const id = automation === "placeFree" ? "bkg_1" : "bel_1";
    const h = host(
      {
        "bookings.class": [
          {
            ...CLASS,
            state: classState,
            startsAt: inHours(startsIn),
            endsAt: inHours(startsIn + 1),
          },
        ],
        "bookings.booking": [booking({ state, toldAt: inHours(0) })],
        "bookings.placebell": [
          { id: "bel_1", class: "cls_1", person: "per_bob", active, toldAt: inHours(0) },
        ],
      },
      { "capacity.get": () => ({ status: available === 0 ? "sold_out" : "available", available }) },
    );
    return h
      .runAutomation(automation, {
        record: { object, id },
        change: { action: "updated", diff: { toldAt: { before: null, after: inHours(0) } } },
      })
      .then((run) => ({ run, sends: asked(h) }));
  };

  it("tells whoever the host noted that a place is free, while it still is", async () => {
    const waiter = await told("placeFree");
    expect(waiter.run.undeclared).toEqual([]);
    expect(waiter.sends).toEqual([{ kind: "waitingList", record: "bkg_1", message: "placeFree" }]);
    const bell = await told("placeAlert");
    expect(bell.run.undeclared).toEqual([]);
    expect(bell.sends).toEqual([{ kind: "placeAlert", record: "bel_1", message: "open" }]);
  });

  it("tells nobody of a place that went meanwhile, or in a class that is off or has begun", async () => {
    for (const automation of ["placeFree", "placeAlert"] as const) {
      expect((await told(automation, { available: 0 })).sends).toEqual([]);
      expect((await told(automation, { classState: "cancelled" })).sends).toEqual([]);
      expect((await told(automation, { startsIn: -1 })).sends).toEqual([]);
      expect((await told(automation, { available: null })).sends).toHaveLength(1);
    }
    expect((await told("placeFree", { state: "booked" })).sends).toEqual([]);
    expect((await told("placeAlert", { active: false })).sends).toEqual([]);
  });
});

describe("a change or a cancellation by the gym", () => {
  const records = {
    "bookings.class": [CLASS],
    "bookings.booking": [
      booking({}),
      booking({ id: "bkg_2", person: "per_bob", state: "waiting" }),
      booking({ id: "bkg_3", person: "per_bob", state: "cancelled" }),
    ],
  };

  it("a new time: those booked and waiting, an updated calendar file for the booked", async () => {
    const before = inHours(29);
    const h = host(records);
    const run = await h.runAutomation("classChanged", {
      record: { object: "bookings.class", id: "cls_1" },
      change: { action: "updated", diff: { startsAt: { before, after: CLASS.startsAt } } },
    });
    expect(run.undeclared).toEqual([]);
    const flags = { moved: true, notMoved: false, before, endChanged: false, roomChanged: false };
    expect(asked(h)).toEqual([
      {
        kind: "change",
        record: "bkg_1",
        message: "changed",
        values: { ...flags, stays: "booking", keep: true },
      },
      {
        kind: "change",
        record: "bkg_2",
        message: "changed",
        values: { ...flags, stays: "waiting", keep: false },
      },
    ]);
  });

  // Stage 154, amending stage 31's decision 16.
  const swap = (before: string, after: string) => ({
    record: { object: "bookings.class", id: "cls_1" },
    change: { action: "updated" as const, diff: { staffMember: { before, after } } },
  });
  const telling = (on: boolean) => ({
    "extensionSettings.list": () => ({
      items: [{ extension: "bookings", values: { tellCoachChange: on } }],
    }),
  });
  const taken = { "bookings.class": [{ ...CLASS, staffMember: "coach_2" }] };

  it("a stand-in: those booked are told, never the waiting, where the business chose to", async () => {
    const h = host({ ...records, ...taken }, telling(true));
    const run = await h.runAutomation("coachChanged", swap("coach_1", "coach_2"));
    expect(run.undeclared).toEqual([]);
    expect(asked(h)).toMatchObject([{ kind: "coachChange", record: "bkg_1", message: "changed" }]);
    expect(asked(h)).toHaveLength(1);
  });

  it("a stand-in: nobody is told to begin with, nor of one changed back or a class called off", async () => {
    const quiet = async (
      classes: Record<string, unknown>,
      on: boolean,
      event = swap("coach_1", "coach_2"),
    ) => {
      const h = host({ ...records, "bookings.class": [{ ...CLASS, ...classes }] }, telling(on));
      await h.runAutomation("coachChanged", event);
      expect(h.routineSends).toEqual([]);
    };
    await quiet({ staffMember: "coach_2" }, false);
    await quiet({ staffMember: "coach_1" }, true);
    await quiet({ staffMember: null }, true);
    await quiet({ staffMember: "coach_2", state: "cancelled" }, true);
    expect(bookings.settings?.tellCoachChange?.default).toBe(false);
  });

  it("a time or room change's email is not sent for a coach swap (decision 16)", async () => {
    const h = host(records);
    const run = await h.runAutomation("classChanged", {
      record: { object: "bookings.class", id: "cls_1" },
      change: { action: "updated", diff: { staffMember: { before: "coach_1", after: "coach_2" } } },
    });
    expect(run.undeclared).toEqual([]);
    expect(h.routineSends).toEqual([]);
  });

  it("a cancellation: each booking it cancelled; a paid drop-in's money goes back", async () => {
    const h = host(
      {
        "bookings.class": [{ ...CLASS, state: "cancelled", cancelledReason: "Coach unwell" }],
        "bookings.booking": [
          booking({ state: "cancelled_by_us" }),
          booking({
            id: "bkg_d",
            person: "per_bob",
            state: "cancelled_by_us",
            dropInOrder: "ord_1",
          }),
          booking({ id: "bkg_u", person: null, state: "cancelled_by_us", dropInOrder: "ord_2" }),
          // Cancelled late first: half the price came back as credit, or, let off, all of it.
          ...[12.5, 25].map((missCredit) =>
            booking({
              id: `bkg_credit_${missCredit}`,
              state: "cancelled_by_us",
              dropInOrder: "ord_1",
              dropInPrice: 25,
              missCredit,
            }),
          ),
          booking({ id: "bkg_x", person: "per_bob", state: "cancelled" }),
        ],
      },
      {
        "order.get": (input) =>
          input.id === "ord_1" ? { id: "ord_1", state: "paid", paid: 2500 } : { state: "expired" },
      },
    );
    const run = await h.runAutomation("classCancelled", {
      record: { object: "bookings.class", id: "cls_1" },
      change: { action: "updated", diff: { state: { before: "scheduled", after: "cancelled" } } },
    });
    expect(run.undeclared).toEqual([]);
    expect(asked(h)).toEqual([
      {
        kind: "cancellation",
        record: "bkg_1",
        message: "cancelled",
        values: { money: "membership" },
      },
      { kind: "cancellation", record: "bkg_d", message: "cancelled", values: { money: "refund" } },
      { kind: "cancellation", record: "bkg_u", message: "cancelled", values: { money: "unpaid" } },
      {
        kind: "cancellation",
        record: "bkg_credit_12.5",
        message: "cancelled",
        values: { money: "rest" },
      },
      {
        kind: "cancellation",
        record: "bkg_credit_25",
        message: "cancelled",
        values: { money: "credit" },
      },
    ]);
  });
});

describe("classReminder", () => {
  it("reminds everyone booked and a visitor's paid hold, nobody waiting or cancelled", async () => {
    const h = host({
      "bookings.class": [CLASS],
      "bookings.booking": [
        booking({}),
        booking({ id: "bkg_w", state: "waiting" }),
        booking({ id: "bkg_c", state: "cancelled" }),
        booking({ id: "bkg_v", person: null, state: "pending", dropInOrder: "ord_1" }),
        booking({ id: "bkg_p", person: "per_bob", state: "pending", dropInOrder: "ord_2" }),
      ],
    });
    const run = await h.runAutomation("classReminder", {
      record: { object: "bookings.class", id: "cls_1" },
    });
    expect(run.undeclared).toEqual([]);
    expect(asked(h)).toEqual([
      { kind: "reminder", record: "bkg_1", message: "reminder" },
      { kind: "reminder", record: "bkg_v", message: "reminder" },
    ]);
  });

  it("does not run for a cancelled class, nor remind of one already started", async () => {
    const cancelled = host({
      "bookings.class": [{ ...CLASS, state: "cancelled" }],
      "bookings.booking": [booking({})],
    });
    const run = await cancelled.runAutomation("classReminder", {
      record: { object: "bookings.class", id: "cls_1" },
    });
    expect(run.matched).toBe(false);
    const started = host({
      "bookings.class": [{ ...CLASS, startsAt: inHours(-1) }],
      "bookings.booking": [booking({})],
    });
    await started.runAutomation("classReminder", {
      record: { object: "bookings.class", id: "cls_1" },
    });
    expect(started.routineSends).toEqual([]);
  });
});

describe("before a class, by itself (stage 173)", () => {
  const soon = { ...CLASS, startsAt: new Date(Date.now() + 7_200_000).toISOString() };

  it("the reminder says by when to check in, only where the place would go", async () => {
    const by = "2026-12-07T05:55:00.000Z";
    const h = host(
      {
        "bookings.class": [CLASS],
        "bookings.booking": [booking({}), booking({ id: "bkg_2", person: "per_bob" })],
      },
      {
        "state.ahead": (input) => {
          expect(input).toEqual({ object: "bookings.booking", ids: ["bkg_1", "bkg_2"] });
          return { items: [{ id: "bkg_1", at: by, needs: null, has: null, byItself: true }] };
        },
      },
    );
    const run = await h.runAutomation("classReminder", {
      record: { object: "bookings.class", id: "cls_1" },
    });
    expect(run.undeclared).toEqual([]);
    expect(asked(h)).toEqual([
      { kind: "reminder", record: "bkg_1", message: "reminder", values: { by, early: true } },
      { kind: "reminder", record: "bkg_2", message: "reminder" },
    ]);
  });

  it.each([
    ["given_away", false],
    ["no_show_given", true],
  ])("tells whoever lost their place, and whether it counts (%s)", async (state, counts) => {
    const h = host({ "bookings.class": [CLASS], "bookings.booking": [booking({ state })] });
    const run = await h.runAutomation("placeGivenAway", {
      record: { object: "bookings.booking", id: "bkg_1" },
      change: { action: "updated", diff: { state: { before: "booked", after: state } } },
    });
    expect(run.undeclared).toEqual([]);
    expect(asked(h)).toEqual([
      { kind: "placeGiven", record: "bkg_1", message: "given", values: { counts } },
    ]);
  });

  it("tells nobody who was let back in at the desk meanwhile", async () => {
    const h = host({
      "bookings.class": [CLASS],
      "bookings.booking": [booking({ state: "attended" })],
    });
    await h.runAutomation("placeGivenAway", {
      record: { object: "bookings.booking", id: "bkg_1" },
      change: { action: "updated", diff: { state: { before: "booked", after: "given_away" } } },
    });
    expect(asked(h)).toEqual([]);
  });

  it.each([
    ["asks the admins about a class with too few people", { has: 1, byItself: false }, true],
    ["says nothing of one the host cancels itself", { has: 1, byItself: true }, false],
    ["says nothing once enough are booked", { has: 2, byItself: false }, false],
  ])("%s", async (_, small, told) => {
    const h = host(
      { "bookings.class": [soon] },
      {
        "state.ahead": () => ({ items: [{ id: "cls_1", at: soon.startsAt, needs: 2, ...small }] }),
      },
    );
    const run = await h.runAutomation("smallClassAsked", {
      record: { object: "bookings.class", id: "cls_1" },
    });
    expect(run.undeclared).toEqual([]);
    expect(run.value).toEqual(told ? { notified: true, booked: 1 } : { notified: false });
    expect(run.notifications).toHaveLength(told ? 1 : 0);
  });
});

describe("dropInOrder", () => {
  it("the refund made; nothing for an order that paid for no class", async () => {
    const h = host(
      {
        "bookings.class": [CLASS],
        "bookings.booking": [booking({ state: "cancelled", dropInOrder: "ord_1" })],
        order: [{ id: "ord_1", state: "refunded" }],
      },
      { "order.get": () => ({ id: "ord_1", state: "refunded", paid: 2500 }) },
    );
    const run = await h.runAutomation("dropInOrder", { record: { object: "order", id: "ord_1" } });
    expect(run.undeclared).toEqual([]);
    expect(asked(h)).toEqual([{ kind: "dropIn", record: "ord_1", message: "refunded" }]);
    const other = host(
      {
        "bookings.class": [CLASS],
        "bookings.booking": [],
        order: [{ id: "ord_9", state: "refunded" }],
      },
      { "order.get": () => ({ id: "ord_9", state: "refunded", paid: 100 }) },
    );
    await other.runAutomation("dropInOrder", { record: { object: "order", id: "ord_9" } });
    expect(other.routineSends).toEqual([]);
  });

  it("a visitor's payment staff still have to settle: held; nothing once it has a Person", async () => {
    const held = host(
      {
        "bookings.class": [CLASS],
        "bookings.booking": [booking({ person: null, state: "pending", dropInOrder: "ord_1" })],
        order: [{ id: "ord_1", state: "paid" }],
      },
      { "order.get": () => ({ id: "ord_1", state: "paid", paid: 2500 }) },
    );
    await held.runAutomation("dropInOrder", { record: { object: "order", id: "ord_1" } });
    expect(asked(held)).toEqual([{ kind: "dropIn", record: "ord_1", message: "held" }]);
    const settled = host(
      {
        "bookings.class": [CLASS],
        "bookings.booking": [booking({ state: "booked", dropInOrder: "ord_1" })],
        order: [{ id: "ord_1", state: "paid" }],
      },
      { "order.get": () => ({ id: "ord_1", state: "paid", paid: 2500 }) },
    );
    await settled.runAutomation("dropInOrder", { record: { object: "order", id: "ord_1" } });
    expect(settled.routineSends).toEqual([]);
  });
});

describe("several changes to one class", () => {
  it("are told once, by the last run, with all of them", async () => {
    const h = host({ "bookings.class": [CLASS], "bookings.booking": [booking({})] });
    // An earlier run noted a room change and is still settling (the test host skips the wait,
    // so its note is set here): the time change a moment later takes the turn.
    await h.storage.set("changed:cls_1", {
      startsBefore: null,
      time: false,
      end: false,
      room: true,
      turn: "run_room",
    });
    const run = await h.runAutomation("classChanged", {
      record: { object: "bookings.class", id: "cls_1" },
      change: {
        action: "updated",
        diff: { startsAt: { before: inHours(29), after: CLASS.startsAt } },
      },
      runId: "run_time",
    });
    expect(run.undeclared).toEqual([]);
    expect(asked(h)).toEqual([
      expect.objectContaining({
        values: expect.objectContaining({ moved: true, roomChanged: true }),
      }),
    ]);
    // Told: the turn is given up, so the room run, waking, finds nothing to tell.
    expect(h.storage.get("changed:cls_1")).toBeUndefined();
  });

  it("changed and changed back tells nothing; an end-only change is told, with the file", async () => {
    const h = host({ "bookings.class": [CLASS], "bookings.booking": [booking({})] });
    await h.runAutomation("classChanged", {
      record: { object: "bookings.class", id: "cls_1" },
      change: {
        action: "updated",
        diff: { startsAt: { before: CLASS.startsAt, after: CLASS.startsAt } },
      },
      runId: "run_back",
    });
    expect(h.routineSends).toEqual([]);
    await h.runAutomation("classChanged", {
      record: { object: "bookings.class", id: "cls_1" },
      change: {
        action: "updated",
        diff: { endsAt: { before: inHours(30.5), after: CLASS.endsAt } },
      },
      runId: "run_end",
    });
    expect(asked(h)).toEqual([
      {
        kind: "change",
        record: "bkg_1",
        message: "changed",
        values: {
          moved: false,
          notMoved: true,
          endChanged: true,
          roomChanged: false,
          stays: "booking",
          keep: true,
        },
      },
    ]);
  });
});

describe("a send that fails part way, retried", () => {
  it("keeps the class's turn, so the retry still tells; the turn goes after the send", async () => {
    let failed = false;
    const h = host({ "bookings.class": [CLASS], "bookings.booking": [booking({})] }, {}, () => {
      if (!failed) {
        failed = true;
        throw new Error("the queue is full");
      }
      return { sent: 1, held: 0, off: false, none: false };
    });
    const run = await h.runAutomation("classChanged", {
      record: { object: "bookings.class", id: "cls_1" },
      change: {
        action: "updated",
        diff: { endsAt: { before: inHours(30.5), after: CLASS.endsAt } },
      },
      runId: "run_blip",
      retries: 2,
    });
    expect(run.error).toBeNull();
    expect(failed).toBe(true);
    expect(run.steps.map((s) => s.name)).toEqual(["note", "settle", "compose", "send", "release"]);
    expect(h.storage.get("changed:cls_1")).toBeUndefined();
  });
});

describe("noAttendanceTaken", () => {
  it("tells the admins when people were booked and nobody was marked", async () => {
    const h = host({
      "bookings.class": [CLASS],
      "bookings.booking": [booking({}), booking({ id: "b2" })],
    });
    const run = await h.runAutomation("noAttendanceTaken", {
      record: { object: "bookings.class", id: "cls_1" },
    });
    expect(run.undeclared).toEqual([]);
    expect(run.value).toEqual({ notified: true, booked: 2, marked: 0 });
    expect(run.notifications).toHaveLength(1);
  });

  it("says nothing once anyone on it was marked", async () => {
    const h = host({
      "bookings.class": [CLASS],
      "bookings.booking": [booking({}), booking({ id: "b2", state: "attended" })],
    });
    const run = await h.runAutomation("noAttendanceTaken", {
      record: { object: "bookings.class", id: "cls_1" },
    });
    expect(run.value).toMatchObject({ notified: false, marked: 1 });
    expect(run.notifications).toEqual([]);
  });
});

describe("the declared words, as the host renders them", () => {
  const values = {
    class: "Strength",
    when: "Monday 7 December at 06:00 (Australia/Sydney time)",
    room: "Studio A",
    link: "https://gym.example/bookings",
    member: "Sam",
  };
  const render = (template: string, extra: Record<string, string | null> = {}) =>
    renderTemplate(parseTemplate(template), { ...values, ...extra });

  it("tells the member, and a parent naming the child", () => {
    const booked = bookingsRoutineMail.confirmation.messages.booked;
    expect(render(booked.subject)).toBe("Booked: Strength");
    expect(render(booked.text)).toBe(
      [
        "You are booked into Strength on Monday 7 December at 06:00 (Australia/Sydney time), in Studio A.",
        "",
        "The attached file adds it to your calendar.",
        "You can see your bookings when you sign in: https://gym.example/bookings.",
      ].join("\n"),
    );
    expect(render(booked.guardian.subject)).toBe("Booked: Strength (Sam)");
    expect(render(booked.guardian.text)).toContain("Sam is booked into Strength");
  });

  it("leaves out what is empty: no room, no link", () => {
    const reminder = bookingsRoutineMail.reminder.messages.reminder;
    expect(render(reminder.text, { room: null, link: null })).toBe(
      [
        "A reminder: you are booked into Strength on Monday 7 December at 06:00 (Australia/Sydney time).",
        "If you cannot come, cancel when you sign in, so someone waiting can have the place.",
        "",
        "You can see your bookings when you sign in.",
      ].join("\n"),
    );
  });

  it("says a change as the flags say", () => {
    const changed = bookingsRoutineMail.change.messages.changed;
    const moved = render(changed.text, {
      moved: "",
      notMoved: null,
      before: "Sunday 6 December at 06:00 (Australia/Sydney time)",
      endChanged: null,
      roomChanged: null,
      ends: "07:00",
      stays: "booking stays",
      keep: "",
    });
    expect(moved).toContain(
      "Strength on Sunday 6 December at 06:00 (Australia/Sydney time) has moved to Monday 7 December at 06:00 (Australia/Sydney time).",
    );
    expect(moved).toContain("Your booking stays as it is.");
    expect(moved).toContain("The attached file updates it in your calendar.");
    expect(moved).not.toContain("ends at");
  });
});

describe("feedbackAfterClass (stage 29 step 5)", () => {
  const chosen = (feedbackForm: string | null) => ({
    "extensionSettings.list": () => ({
      items: [{ extension: "bookings", values: { feedbackForm, feedbackMinutes: 180 } }],
    }),
  });

  it("asks the host for the feedback email about a booking ticked as come, once a form is chosen", async () => {
    const h = host(
      { "bookings.class": [CLASS], "bookings.booking": [booking({ state: "attended" })] },
      chosen("how-was-your-class"),
    );
    const run = await h.runAutomation("feedbackAfterClass", {
      record: { object: "bookings.booking", id: "bkg_1" },
    });
    expect(run.undeclared).toEqual([]);
    // The host makes the link and decides who it goes to: the pack names the booking only.
    expect(asked(h)).toEqual([{ kind: "feedback", record: "bkg_1", message: "ask" }]);
  });

  it("asks nothing with no form chosen, or for a booking unticked since", async () => {
    const none = host(
      { "bookings.class": [CLASS], "bookings.booking": [booking({ state: "attended" })] },
      chosen(null),
    );
    await none.runAutomation("feedbackAfterClass", {
      record: { object: "bookings.booking", id: "bkg_1" },
    });
    expect(none.routineSends).toEqual([]);
    const unticked = host(
      { "bookings.class": [CLASS], "bookings.booking": [booking({ state: "booked" })] },
      chosen("how-was-your-class"),
    );
    await unticked.runAutomation("feedbackAfterClass", {
      record: { object: "bookings.booking", id: "bkg_1" },
    });
    expect(unticked.routineSends).toEqual([]);
  });

  it("is a follow-up with a personal link a person chose, at the tick's moment", () => {
    const kind = bookings.routineMail?.feedback;
    expect(kind?.purpose).toBe("follow_up");
    expect(kind?.slots?.form).toEqual({
      formLink: { object: "forms.form", setting: "feedbackForm", days: 7, once: 30 },
    });
    expect(bookings.settings?.feedbackForm).toMatchObject({ type: "text", personApproves: true });
    expect(bookings.automations?.feedbackAfterClass?.trigger).toEqual({
      type: "dateRelative",
      object: "bookings.booking",
      field: "markedAt",
      minutesAfter: { setting: "feedbackMinutes" },
    });
  });
});

describe("one to ones (stage 152)", () => {
  const appointment = (values: Record<string, unknown> = {}) => ({
    id: "apt_1",
    service: "svc_1",
    person: "per_ann",
    staffMember: "coach_1",
    startsAt: inHours(30),
    endsAt: inHours(31),
    timezone: "Australia/Sydney",
    state: "booked",
    ...values,
  });
  const told = async (
    automation: "oneToOneBooked" | "oneToOneChanged" | "oneToOneCancelled" | "oneToOneReminder",
    values: Record<string, unknown>,
    service: Record<string, unknown> = {},
  ) => {
    const h = host({
      "bookings.service": [{ id: "svc_1", title: "Personal training", ...service }],
      "bookings.appointment": [appointment(values)],
    });
    const run = await h.runAutomation(automation, {
      record: { object: "bookings.appointment", id: "apt_1" },
    });
    expect(run.undeclared).toEqual([]);
    return asked(h).map(({ kind, message, values: sent }) => ({ kind, message, ...sent }));
  };

  it("says it is booked, or moved when it came from another time", async () => {
    expect(await told("oneToOneBooked", {})).toEqual([
      { kind: "oneToOneConfirmation", message: "booked", video: false, twoLeft: false },
    ]);
    expect(await told("oneToOneBooked", { movedFrom: "apt_0" }, { video: true })).toEqual([
      { kind: "oneToOneConfirmation", message: "moved", video: true, twoLeft: false },
    ]);
  });

  it("says what comes back when the gym cancels: a session, nothing to pay, or money", async () => {
    const cancelled = (values: Record<string, unknown>) =>
      told("oneToOneCancelled", { state: "cancelled_by_us", ...values });
    expect(await cancelled({ holder: "pass_1" })).toMatchObject([{ money: "returned" }]);
    expect(await cancelled({ owes: true, amount: 55 })).toMatchObject([{ money: "unpaid" }]);
    expect(await cancelled({ owes: true, paidAt: inHours(-1) })).toMatchObject([{ money: "paid" }]);
  });

  it("tells of a change of coach and reminds, and says nothing of one that has been", async () => {
    expect(await told("oneToOneChanged", {})).toMatchObject([{ message: "changed" }]);
    expect(await told("oneToOneReminder", {})).toMatchObject([{ message: "reminder" }]);
    const past = { startsAt: inHours(-2), endsAt: inHours(-1) };
    expect(await told("oneToOneBooked", past)).toEqual([]);
    expect(await told("oneToOneChanged", past)).toEqual([]);
  });

  it("reads plainly, with or without a coach, a room and a video call", () => {
    const { booked, moved } = bookingsRoutineMail.oneToOneConfirmation.messages;
    const values = {
      session: "Personal training",
      when: "Thursday 4 February at 06:30",
      coach: "Tess",
      room: null,
      video: null,
      link: null,
      oldWhen: "Tuesday 2 February at 07:00",
    };
    const words = (template: string, over: Record<string, string | null> = {}) =>
      renderTemplate(parseTemplate(template), { ...values, ...over });
    expect(words(booked.text).split("\n")[0]).toBe(
      "You are booked for Personal training with Tess on Thursday 4 February at 06:30.",
    );
    expect(words(booked.text)).not.toContain("video");
    expect(words(booked.text, { video: "" })).toContain("It is by video.");
    expect(words(moved.text).split("\n")[0]).toBe(
      "Personal training has moved from Tuesday 2 February at 07:00 to Thursday 4 February at 06:30, with Tess.",
    );
  });
});
