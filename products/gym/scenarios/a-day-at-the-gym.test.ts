// A day at a gym on the gym product (stage 91 Part H): the owner puts a class on today's timetable
// and a ten-class pass on sale, and files a safety procedure under the section the gym's setup made;
// the front desk sells a member the pass; the member books the class from the app; the coach reads
// the procedure, opens the day, ticks who came; and the member's pass shows the class used.
// Bookings, Memberships and Knowledge, through their operations, as the people who do it.
import { beforeAll, describe, expect, it } from "vitest";
import { type Customer, type ProductHost, productHost } from "../../src/testing/index.ts";

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const ZONE = "Australia/Sydney";

interface Rec {
  id: string;
  title: string;
  values: Record<string, unknown>;
}
type Out = Record<string, unknown> & { result: string; bookingId?: string };

let gym: ProductHost;
let member: Customer;

beforeAll(async () => {
  gym = await productHost("gym");
  member = await gym.customer("member");
}, 600_000);

describe("a day at the gym", () => {
  let classId: string;
  let passId: string;
  let procedureId: string;
  let bookingId: string;
  /** The class's start: the coach's work runs at it, so it is the coach's today. */
  let startsAt: Date;

  it("has a coach role, from Bookings, Programs and Rostering together", () => {
    expect(Object.keys(gym.roles)).toContain("staffmember");
  });

  it("starts with the owner's timetable, a pass on sale, and a procedure in setup's Safety section", async () => {
    const { admin } = gym;
    const type = await admin.call<Rec>("record.create", {
      object: "bookings.classtype",
      values: { name: "Strength" },
    });
    startsAt = new Date(Date.now() + 5 * MINUTE);
    classId = (
      await admin.call<Rec>("record.create", {
        object: "bookings.class",
        values: {
          classType: type.id,
          startsAt: startsAt.toISOString(),
          endsAt: new Date(startsAt.getTime() + HOUR).toISOString(),
          timezone: ZONE,
          places: 12,
        },
      })
    ).id;
    const passType = await admin.call<Rec>("record.create", {
      object: "memberships.passtype",
      values: { title: "Ten classes", price: 180, uses: 10, validDays: 90, status: "on_sale" },
    });
    // The procedure goes in the section the gym's setup made: the business never made one.
    const safety = await gym.setupId("knowledge:section:safety");
    expect(safety).toBeTruthy();
    const sections = await admin.call<{ items: Rec[] }>("record.list", {
      object: "knowledge.section",
    });
    expect(sections.items.map((s) => s.title).sort()).toEqual(["Front desk", "Safety"]);
    procedureId = (
      await admin.call<{ id: string }>("x.knowledge.draftProcedure", {
        title: "Spotting a heavy lift",
        notes: "Stand behind, hands ready, call the lift.",
        section: safety,
      })
    ).id;
    await admin.call("record.update", {
      object: "knowledge.procedure",
      id: procedureId,
      values: { mustRead: { everyone: false, roles: ["bookings.staffmember"] } },
    });
    await admin.call("record.publish", { object: "knowledge.procedure", id: procedureId });
    const filed = await admin.call<Rec>("record.get", {
      object: "knowledge.procedure",
      id: procedureId,
    });
    expect(filed.values.section).toBe(safety);
    // The front desk sells the member a pass.
    passId = (
      await gym.staff.call<{ passId: string }>("x.memberships.givePass", {
        personId: member.personId,
        passTypeId: passType.id,
        reason: "Bought at the desk",
      })
    ).passId;
  });

  it("lets the member book the class from the app, on their pass", async () => {
    const out = await member.call<Out>("x.bookings.book", { classId });
    expect(out).toMatchObject({ result: "booked", holderId: passId });
    bookingId = out.bookingId as string;
  });

  it("gives the coach the procedure to read, and the day's class with the member on its list", async () => {
    const coach = gym.roles.staffmember;
    if (!coach) throw new Error("the gym has a coach role");
    const toRead = await coach.call<{ toRead: { id: string; version: number }[] }>(
      "x.knowledge.toRead",
      {},
    );
    expect(toRead.toRead).toContainEqual(expect.objectContaining({ id: procedureId, version: 1 }));
    await coach.call("x.knowledge.confirm", { id: procedureId, version: 1 });

    const at = { at: startsAt };
    const date = new Intl.DateTimeFormat("en-CA", { timeZone: ZONE }).format(startsAt);
    const day = await coach.call<{ classes: { id: string }[] }>(
      "x.bookings.day",
      { date, timeZone: ZONE },
      at,
    );
    expect(day.classes.map((c) => c.id)).toContain(classId);
    const roster = await coach.call<{ bookings: { id: string }[] }>(
      "x.bookings.roster",
      { classId },
      at,
    );
    expect(roster.bookings.map((b) => b.id)).toEqual([bookingId]);
    expect(await coach.call<Out>("x.bookings.markAttended", { bookingId }, at)).toMatchObject({
      result: "attended",
    });
    // The coach handles no money: no pass is theirs to give.
    expect(
      await coach.refused("x.memberships.givePass", {
        personId: member.personId,
        passTypeId: "x",
        reason: "A favour",
      }),
    ).toMatchObject({ code: "forbidden" });
  });

  it("shows the member's booking attended and one class of their pass used", async () => {
    const booking = await gym.admin.call<Rec>("record.get", {
      object: "bookings.booking",
      id: bookingId,
    });
    expect(booking.values.state).toBe("attended");
    const pass = await gym.admin.call<Rec>("record.get", {
      object: "memberships.pass",
      id: passId,
    });
    expect(pass.values).toMatchObject({ uses: 10, left: 9 });
  });
});
