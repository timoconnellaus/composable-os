// Stage 162 on the packs as a gym runs them: a member who pauses is told which classes are inside it,
// they are cancelled and their places are free, nothing is booked on the plan while it is paused, and
// a class after they are back is kept.

import { runPauseReleases, type SubscriptionPausing } from "@composable-os/core";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { setPreset } from "./automation-fixture.ts";
import { db, newCustomer, run, unique } from "./helpers.ts";
import { waitDelivered } from "./jobs.ts";
import { gymHost } from "./pack-files.ts";
import { DAY, join, openBusiness, outside, staff, subscription, WAIT } from "./plans-on-sale.ts";

interface Out {
  result: string;
  bookingId?: string;
  reason?: string;
}
const YOGA = unique("Yoga");
let yoga: string;
const create = async (object: string, values: Record<string, unknown>) =>
  (await run<{ id: string }>("record.create", { object, values }, staff())).id;
const stateOf = async (id: string) =>
  (
    await run<{ values: { state: string } }>(
      "record.get",
      { object: "bookings.booking", id },
      staff(),
    )
  ).values.state;
const klass = (inDays: number, classType = yoga) => {
  const startsAt = new Date(Date.now() + inDays * DAY).toISOString();
  return create("bookings.class", {
    classType,
    startsAt,
    endsAt: new Date(Date.parse(startsAt) + 3_600_000).toISOString(),
    timezone: "UTC",
    places: 10,
  });
};

beforeAll(async () => {
  await openBusiness(["bookings", "memberships"], gymHost);
  await run(
    "extensionSettings.update",
    { extension: "bookings", values: { opensDays: 30 } },
    staff(),
  );
  yoga = await create("bookings.classtype", { name: YOGA, dropInPrice: 25 });
}, 120_000);
afterAll(async () => {
  await setPreset("balanced");
});

describe("a gym member's classes", () => {
  it("inside a pause are named, cancelled and not booked again until they are back", async () => {
    const { planId, priceIds } = await run<{ planId: string; priceIds: string[] }>(
      "x.memberships.savePlan",
      {
        title: unique("Full Gym "),
        status: "on_sale",
        prices: [{ amount: 59, unit: "month", count: 1 }],
        pausing: { who: "members" },
      },
      staff(),
    );
    const who = await join("classes", planId, priceIds[0] as string);
    const as = outside(who.member);
    const book = (classId: string) => run<Out>("x.bookings.book", { classId }, as);
    const [inside, other, after] = await Promise.all([klass(2), klass(4), klass(12)]);
    const [first, kept] = [await book(inside), await book(after)];
    expect([first, kept].map((b) => [b.result, b.reason])).toEqual([
      ["booked", undefined],
      ["booked", undefined],
    ]);
    const backOn = new Date(Date.now() + 8 * DAY).toISOString().slice(0, 10);
    const { items } = await run<{ items: SubscriptionPausing[] }>(
      "subscription.pausing",
      { ids: [who.id], backOn },
      as,
    );
    expect(items[0]?.chosen).toMatchObject({ refusals: [], fee: 0 });
    // By what it is of, never the booking's own title, which is the member's name.
    expect(items[0]?.bookings.map((b) => b.title)).toEqual([YOGA]);
    await run("subscription.pause", { id: who.id, backOn }, as);
    await waitDelivered(
      async () => expect((await subscription(who.id))?.state).toBe("paused"),
      WAIT,
    );
    await waitDelivered(
      async () => expect(await stateOf(first.bookingId as string)).toBe("cancelled_by_us"),
      WAIT,
    );
    expect(await stateOf(kept.bookingId as string)).toBe("booked");
    expect(await book(other)).toMatchObject({ result: "refused" });
    await run("subscription.unpause", { id: who.id }, as);
    await waitDelivered(
      async () => expect((await subscription(who.id))?.state).toBe("active"),
      WAIT,
    );
    await waitDelivered(async () => expect((await book(other)).result).toBe("booked"), WAIT);
  }, 120_000);

  it("stay theirs while the payment provider doesn't have the pause", async () => {
    const { planId, priceIds } = await run<{ planId: string; priceIds: string[] }>(
      "x.memberships.savePlan",
      {
        title: unique("Waits "),
        status: "on_sale",
        prices: [{ amount: 59, unit: "month", count: 1 }],
        pausing: { who: "members" },
      },
      staff(),
    );
    const who = await join("waits", planId, priceIds[0] as string);
    const as = outside(who.member);
    const { bookingId } = await run<Out>("x.bookings.book", { classId: await klass(2) }, as);
    const backOn = new Date(Date.now() + 8 * DAY).toISOString().slice(0, 10);
    // The call to the provider is lost on its way: nobody knows yet, and nothing is paused.
    const integrations = Object.create(as.integrations as object, {
      callAsHost: { value: () => Promise.reject(new Error("no answer")) },
    });
    expect(
      await run("subscription.pause", { id: who.id, backOn }, { ...as, integrations }),
    ).toMatchObject({ asked: "unknown" });
    await runPauseReleases(db);
    expect(await stateOf(bookingId as string)).toBe("booked");
  }, 60_000);

  it("after a member's last day are cancelled when they cancel, and nothing before it", async () => {
    const { planId, priceIds } = await run<{ planId: string; priceIds: string[] }>(
      "x.memberships.savePlan",
      {
        title: unique("Weekly "),
        status: "on_sale",
        prices: [{ amount: 20, unit: "week", count: 1 }],
      },
      staff(),
    );
    const who = await join("leaves", planId, priceIds[0] as string);
    const as = outside(who.member);
    const book = async (inDays: number) =>
      (await run<Out>("x.bookings.book", { classId: await klass(inDays) }, as)).bookingId as string;
    const [before, after] = [await book(3), await book(12)];
    const { items } = await run<{
      items: { options: { how: string; lastDay: string; total: number }[] }[];
    }>("subscription.leaving", { ids: [who.id] }, as);
    const option = items[0]?.options[0];
    await run(
      "subscription.cancel",
      { id: who.id, how: option?.how, seen: { lastDay: option?.lastDay, total: option?.total } },
      as,
    );
    await waitDelivered(async () => expect(await stateOf(after)).toBe("cancelled_by_us"), WAIT);
    expect(await stateOf(before)).toBe("booked");
  }, 60_000);

  it("of a child, in a pause or after their last day, give the adult's place back too", async () => {
    const { planId, priceIds } = await run<{ planId: string; priceIds: string[] }>(
      "x.memberships.savePlan",
      {
        title: unique("Kids "),
        status: "on_sale",
        prices: [{ amount: 20, unit: "week", count: 1 }],
        pausing: { who: "members" },
      },
      staff(),
    );
    const kids = await create("bookings.classtype", {
      name: unique("Kids "),
      opensDays: 60,
      adultUnder: 13,
      adultPlace: "place",
    });
    const passTypeId = await create("memberships.passtype", {
      title: unique("Ten classes "),
      price: 50,
      uses: 10,
      validDays: 120,
      status: "on_sale",
    });
    const parent = (await newCustomer(staff(), "parent")).principal;
    const as = outside(parent);
    const born = (years: number) => `${new Date().getUTCFullYear() - years}-01-01`;
    await run("person.birthDate.set", { personId: parent.personId, birthDate: born(40) }, staff());
    const { id: child } = await run<{ id: string }>(
      "person.create",
      { givenName: "Leo", familyName: unique("Nair") },
      staff(),
    );
    await run("person.birthDate.set", { personId: child, birthDate: born(9) }, staff());
    await run("person.link.add", { guardianId: parent.personId, dependantId: child }, staff());
    await run(
      "x.memberships.givePass",
      { personId: parent.personId, passTypeId, reason: "Integration test" },
      staff(),
    );
    const { id } = await join("kids", planId, priceIds[0] as string, {
      member: parent,
      holderPersonId: child,
    });
    const both = async (inDays: number) => {
      const classId = await klass(inDays, kids);
      const booked = await run<Out>(
        "x.bookings.book",
        { classId, forPersonId: child, adult: { personId: parent.personId } },
        as,
      );
      expect(booked.result, JSON.stringify(booked)).toBe("booked");
      return classId;
    };
    const statesOn = async (classId: string) =>
      (
        await run<{ items: { values: { state: string } }[] }>(
          "record.list",
          { object: "bookings.booking", filter: { field: "class", op: "eq", value: classId } },
          staff(),
        )
      ).items.map((b) => b.values.state);
    const [inside, after] = [await both(2), await both(12)];
    expect(await statesOn(inside)).toEqual(["booked", "booked"]);
    const backOn = new Date(Date.now() + 8 * DAY).toISOString().slice(0, 10);
    await run("subscription.pause", { id, backOn }, as);
    const gone = async (classId: string) => {
      const states = await statesOn(classId);
      expect(states).toHaveLength(2);
      expect(states).not.toContain("booked");
    };
    await waitDelivered(() => gone(inside), WAIT);
    expect(await statesOn(after)).toEqual(["booked", "booked"]);
    // Leaving is the parent's own call, which may change neither booking by itself.
    await run("subscription.unpause", { id }, as);
    await waitDelivered(async () => expect((await subscription(id))?.state).toBe("active"), WAIT);
    await run("subscription.cancel", { id }, as);
    await gone(after);
  }, 120_000);
});
