// A waitlist's three ways (stage 165) against the SDK's test host: the choices a business has, and
// what each tool asks the host for and says of its answer. That one place goes to one person, that
// nobody is asked at night and that a skipped person is told why are the host's, tested in
// packages/core/test/waitlist-offers.test.ts and, with this pack, in apps/runner/test.
import { createTestHost, ExtensionToolError } from "@composable-os/sdk/testing";
import { describe, expect, it } from "vitest";
import bookings from "../index.ts";

const STAFF = { kind: "staff", userId: "usr_desk", name: "Desk" } as const;
const MEMBER = { kind: "customer", customerId: "cus_1", personId: "per_me" } as const;

type Fakes = Record<string, (input: Record<string, unknown>) => unknown>;

const refusal =
  (rule: string, extra: Record<string, unknown> = {}) =>
  () => {
    throw new ExtensionToolError("conflict", `Refused: ${rule}`, { rule, ...extra });
  };

/** The member's booking as each read finds it: the last answer stands for every read after it. */
function reads(...answers: Record<string, unknown>[]) {
  let at = 0;
  return () => {
    const values = answers[Math.min(at++, answers.length - 1)];
    return { id: "bkg_1", values: { class: "cls_1", person: "per_me", ...values } };
  };
}

const host = (operations: Fakes) =>
  createTestHost(bookings, {
    records: {
      "bookings.booking": [{ id: "bkg_1", class: "cls_1", person: "per_ann", state: "waiting" }],
    },
    operations: {
      "me.family": () => ({
        self: { personId: "per_me", name: "Priya" },
        dependants: [{ personId: "per_kid", name: "Leo" }],
        guardians: [],
      }),
      ...operations,
    },
  });

const answer = (operations: Fakes, yes = true) =>
  host(operations).runTool("answerFreePlace", { bookingId: "bkg_1", yes }, { caller: MEMBER });

describe("what a business chooses", () => {
  const { settings, objects } = createTestHost(bookings).manifest;

  it("starts as a waitlist always was: the next person is booked in, with no limit on the list", () => {
    expect(settings?.waitlistWay).toMatchObject({ type: "select", default: "next" });
    expect(settings?.answerMinutes).toMatchObject({ default: 60 });
    expect(settings?.askQuietFrom).toMatchObject({ default: 21 * 60 });
    expect(settings?.askQuietUntil).toMatchObject({ default: 7 * 60 });
    expect(settings?.waitlistMost).not.toHaveProperty("default");
    expect(settings?.dropFreeMinutes).not.toHaveProperty("default");
  });

  it("is a person's to change, for the business and for a class type", () => {
    const type = objects.classtype?.fields ?? {};
    for (const name of ["waitlistWay", "answerMinutes", "waitlistMost"]) {
      expect(settings?.[name]?.personApproves).toBe(true);
      expect(type[name]?.personApproves).toBe(true);
    }
  });

  it("gives somebody moved in late the same longer time in both of a cancel's windows", () => {
    const moves = objects.booking?.states?.moves ?? [];
    const window = (to: string) => moves.find((m) => m.from === "booked" && m.to === to)?.window;
    expect(window("cancelled")?.until).toMatchObject({ orLater: "freeUntil" });
    expect(window("late_cancelled")?.from).toEqual(window("cancelled")?.until);
  });
});

describe("answerFreePlace", () => {
  it("books them with yes, and says until when they may still cancel for free", async () => {
    const h = host({
      "my.get": reads(
        { state: "waiting" },
        { state: "booked", holder: "pass_1", freeUntil: "2099-01-01T00:30:00.000Z" },
      ),
      "waitlist.answer": () => ({ id: "bkg_1", booked: true }),
    });
    expect(
      await h.runTool("answerFreePlace", { bookingId: "bkg_1", yes: true }, { caller: MEMBER }),
    ).toEqual({
      result: "booked",
      bookingId: "bkg_1",
      classId: "cls_1",
      holderId: "pass_1",
      freeUntil: "2099-01-01T00:30:00.000Z",
    });
    expect(h.calls.find((c) => c.operation === "waitlist.answer")?.input).toEqual({
      object: "bookings.booking",
      id: "bkg_1",
      yes: true,
    });
  });

  it("passes on how they have what it needs, whichever way the place is taken", async () => {
    const gear = [{ item: "gear_1", way: "borrow" }];
    const taken = () => ({ "my.get": reads({ state: "waiting" }, { state: "booked" }) });
    const yes = async (ops: Fakes) => {
      const h = host(ops);
      await h.runTool(
        "answerFreePlace",
        { bookingId: "bkg_1", yes: true, gear },
        { caller: MEMBER },
      );
      return h.calls;
    };
    const asked = await yes({
      ...taken(),
      "waitlist.answer": () => ({ id: "bkg_1", booked: true }),
    });
    expect(asked.find((c) => c.operation === "waitlist.answer")?.input).toMatchObject({ gear });
    const told = await yes({
      ...taken(),
      "waitlist.answer": refusal("waitlist", { reason: "not_asked" }),
      "my.update": () => ({ id: "bkg_1", values: {} }),
    });
    expect(told.find((c) => c.operation === "my.update")?.input).toMatchObject({
      values: { state: "booked", gear: { items: gear } },
    });
  });

  it("takes a place that everyone was told of, where nobody was asked", async () => {
    const h = host({
      "my.get": reads({ state: "waiting" }, { state: "booked" }),
      "waitlist.answer": refusal("waitlist", { reason: "not_asked" }),
      "my.update": () => ({ id: "bkg_1", values: {} }),
    });
    expect(
      await h.runTool("answerFreePlace", { bookingId: "bkg_1", yes: true }, { caller: MEMBER }),
    ).toMatchObject({ result: "booked" });
    // From waiting or not at all: two answers at once move them once.
    expect(h.calls.find((c) => c.operation === "my.update")?.input).toEqual({
      object: "bookings.booking",
      id: "bkg_1",
      from: "waiting",
      values: { state: "booked" },
    });
  });

  it("says it is gone when somebody else was first, and that they are still on the list", async () => {
    const gone = {
      "my.get": reads({ state: "waiting" }),
      "waitlist.answer": refusal("waitlist", { reason: "gone" }),
      "my.update": refusal("capacity"),
    };
    expect(await answer(gone)).toMatchObject({
      result: "refused",
      reason: "gone",
      message: "It's gone. You're still on the list.",
    });
    expect(
      await answer({ ...gone, "my.get": reads({ state: "waiting", person: "per_kid" }) }),
    ).toMatchObject({ reason: "gone", message: "It's gone. They're still on the list." });
  });

  it("says the class was cancelled when it was, before or while they answered", async () => {
    const said = { result: "refused", reason: "not_running" };
    expect(await answer({ "my.get": reads({ state: "cancelled_by_us" }) })).toMatchObject(said);
    expect(
      await answer({
        "my.get": reads({ state: "waiting" }, { state: "cancelled_by_us" }),
        "waitlist.answer": refusal("waitlist", { reason: "not_waiting" }),
      }),
    ).toMatchObject(said);
  });

  it("is safe to say twice: the second yes finds them booked", async () => {
    expect(await answer({ "my.get": reads({ state: "booked", holder: "pass_1" }) })).toMatchObject({
      result: "booked",
      holderId: "pass_1",
    });
  });

  it("gives the reason they cannot be booked", async () => {
    expect(
      await answer({
        "my.get": reads({ state: "waiting" }),
        "public.get": () => ({ id: "cls_1", values: { state: "scheduled" } }),
        "waitlist.answer": refusal("allowance", { reason: "not_covered" }),
      }),
    ).toMatchObject({ result: "refused", reason: "no_use" });
  });

  it("passes with no, and with nothing left to say no to", async () => {
    const passed = { result: "passed", bookingId: "bkg_1" };
    const waiting = reads({ state: "waiting" });
    const asked = { "my.get": waiting, "waitlist.answer": () => ({ id: "bkg_1", booked: false }) };
    expect(await answer(asked, false)).toEqual(passed);
    const over = { "my.get": waiting, "waitlist.answer": refusal("waitlist", { reason: "gone" }) };
    expect(await answer(over, false)).toEqual(passed);
  });

  it("knows no booking of anyone else's", async () => {
    const none = () => {
      throw new ExtensionToolError("not_found", "No such booking");
    };
    expect(await answer({ "my.get": none })).toMatchObject({
      result: "refused",
      reason: "not_found",
    });
  });
});

describe("tellMeIfPlaceOpens", () => {
  const klass =
    (state = "scheduled", startsAt = "2099-01-01T09:00:00.000Z") =>
    () => ({
      id: "cls_1",
      values: { state, startsAt },
    });
  const full = { "public.get": klass(), "capacity.get": () => ({ status: "sold_out" }) };
  const bell = (operations: Fakes, input: Record<string, unknown> = {}) => {
    const h = host({
      "my.list": () => ({ items: [], nextCursor: null }),
      "my.create": () => ({ id: "bel_1", values: {} }),
      "my.update": () => ({ id: "bel_1", values: {} }),
      ...operations,
    });
    const run = h.runTool(
      "tellMeIfPlaceOpens",
      { classId: "cls_1", on: true, ...input },
      { caller: MEMBER },
    );
    return run.then((out) => ({
      out,
      wrote: h.calls.filter((c) => c.operation === "my.create" || c.operation === "my.update"),
    }));
  };

  it("turns on for a full class, for them or their child, and joins no waitlist", async () => {
    const mine = await bell(full);
    expect(mine.out).toEqual({ result: "on", classId: "cls_1" });
    expect(mine.wrote.map((c) => c.input)).toEqual([
      { object: "bookings.placebell", values: { class: "cls_1", active: true } },
    ]);
    const childs = await bell(full, { forPersonId: "per_kid" });
    expect(childs.wrote[0]?.input).toMatchObject({ forPersonId: "per_kid" });
  });

  it("turns the one they have off and on again", async () => {
    const has = { ...full, "my.list": () => ({ items: [{ id: "bel_1", values: {} }] }) };
    const off = await bell(has, { on: false });
    expect(off.out).toEqual({ result: "off", classId: "cls_1" });
    expect(off.wrote.map((c) => c.input)).toEqual([
      { object: "bookings.placebell", id: "bel_1", values: { active: false } },
    ]);
    expect((await bell(has)).wrote[0]?.input).toMatchObject({ values: { active: true } });
    // Turned off where there is none: nothing to do.
    expect((await bell(full, { on: false })).wrote).toEqual([]);
  });

  it("says to book when a place is free, and refuses a class that is off or has begun", async () => {
    const free = await bell({ ...full, "capacity.get": () => ({ status: "low" }) });
    expect(free.out).toMatchObject({ reason: "changed", message: "A place is free now. Book it." });
    for (const over of [klass("cancelled"), klass("scheduled", "2020-01-01T09:00:00.000Z")]) {
      const refused = await bell({ ...full, "public.get": over });
      expect(refused.out).toMatchObject({ result: "refused", reason: "not_running" });
      expect(refused.wrote).toEqual([]);
    }
  });

  it("is on when it was turned on twice at once", async () => {
    const twice = await bell({ ...full, "my.create": refusal("unique") });
    expect(twice.out).toEqual({ result: "on", classId: "cls_1" });
  });
});

describe("by hand", () => {
  const act = (tool: string, operations: Fakes) =>
    host(operations).runTool(tool, { bookingId: "bkg_1" }, { caller: STAFF });

  it("offers a place to one person, and says why when it cannot", async () => {
    const answerBy = "2099-01-01T09:00:00.000Z";
    expect(await act("offerPlace", { "waitlist.offer": () => ({ answerBy }) })).toEqual({
      result: "asked",
      bookingId: "bkg_1",
      answerBy,
    });
    for (const [why, reason] of [
      ["none_free", "full"],
      ["asked", "changed"],
      ["closed", "waitlist_closed"],
      ["moved_meanwhile", "not_waiting"],
    ]) {
      const refused = refusal("waitlist", { reason: why });
      expect(await act("offerPlace", { "waitlist.offer": refused })).toMatchObject({
        result: "refused",
        reason,
      });
    }
  });

  it("puts one person first", async () => {
    expect(await act("moveUpWaitlist", { "waitlist.moveUp": () => ({ from: 3 }) })).toEqual({
      result: "first",
      bookingId: "bkg_1",
    });
  });

  it("is the desk's", () => {
    expect(bookings.tools?.offerPlace?.permission).toBe("bookings:desk");
    expect(bookings.tools?.moveUpWaitlist?.permission).toBe("bookings:desk");
  });
});
