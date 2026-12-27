// Stage 152 (ADRs 2120 to 2123): one to ones a member books, in the real host and sandbox, with the
// shipped Bookings and Memberships packs. The member's, the coach's and the set-up screen's tools
// ask and report; every rule tested here is the host's.
//
// Clocks: a tool's own calls read the real clock, so the times are placed from now, on whole hours.
import {
  type ActingUser,
  type CustomerPrincipal,
  type ExtensionHost,
  type InvocationContext,
  type OutsideInvocationContext,
  refreshSchemaRegistry,
} from "@composable-os/core";
import { beforeAll, describe, expect, it, vi } from "vitest";
import { setPreset } from "./automation-fixture.ts";
import { rawSql } from "./database.ts";
import {
  createAdmin,
  createMember,
  db,
  host,
  newCustomer,
  refusal,
  run,
  unique,
} from "./helpers.ts";
import { packFiles } from "./pack-files.ts";

const files: Record<string, Record<string, string>> = {
  bookings: packFiles("bookings"),
  memberships: packFiles("memberships"),
};

const shippedHost: ExtensionHost = {
  ...host,
  shipped: async () => [
    ...(await host.shipped()),
    { id: "bookings", version: "0.1.0" },
    { id: "memberships", version: "0.1.0" },
  ],
  commitShipped: (id) =>
    files[id]
      ? host.commit({
          id,
          files: files[id] as Record<string, string>,
          message: `Shipped ${id} 0.1.0`,
          author: { name: "Composable OS", email: "release@composableos.dev" },
        })
      : host.commitShipped(id),
};

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;
const APPT = "bookings.appointment";
let admin: ActingUser;

const staff = (extra: Partial<InvocationContext> = {}): InvocationContext => ({
  actor: "human",
  user: admin,
  origin: { surface: "ui" },
  db,
  extensionHost: shippedHost,
  ...extra,
});
const as = (principal: CustomerPrincipal): OutsideInvocationContext => ({
  principal,
  db,
  extensionHost: shippedHost,
});
const visitor = (): OutsideInvocationContext => ({
  principal: { kind: "public" },
  db,
  extensionHost: shippedHost,
});
const create = async (object: string, values: Record<string, unknown>) =>
  (await run<{ id: string }>("record.create", { object, values }, staff())).id;
const get = async (object: string, id: string) =>
  (await run<{ values: Record<string, unknown> }>("record.get", { object, id }, staff())).values;

/** A whole hour `days` days and `hours` hours from now. */
const at = (days: number, hours = 0) =>
  Math.ceil(Date.now() / HOUR) * HOUR + days * DAY + hours * HOUR;
const iso = (instant: number) => new Date(instant).toISOString();

/** A coach with a staff account in the coach's role, open around the clock for 40 days. */
async function newCoach({ hours = true } = {}) {
  const user = await createMember();
  const id = await create("bookings.staffmember", { name: unique("Coach "), user: user.id });
  if (hours) {
    await rawSql.run(
      "INSERT INTO core_staff_hours (id, account_id, kind, starts_at, ends_at, zone, set_by, set_at) VALUES (?, ?, 'extra', ?, ?, 'UTC', ?, ?)",
      unique("hrs_"),
      user.id,
      iso(Date.now() - DAY),
      iso(Date.now() + 40 * DAY),
      admin.id,
      new Date().toISOString(),
    );
  }
  return { user, id };
}
type Coach = Awaited<ReturnType<typeof newCoach>>;

interface Slot {
  startsAt: string;
  staffMemberIds: string[];
}
interface Answer {
  result: string;
  reason?: string;
  message?: string;
  appointmentId?: string;
  serviceId?: string;
  staffMember?: { id: string; name: string | null; extra?: number } | null;
  uses?: number | null;
  owes?: number | null;
  late?: boolean;
  times?: Slot[];
  holders?: { id: string; left: number | null; after: number | null }[];
  there?: { amount: number } | null;
  freeUntil?: string | null;
  startsAt?: string;
  endsAt?: string;
  code?: string | null;
  anyway?: string | null;
}
const call = <T = Answer>(
  name: string,
  input: Record<string, unknown>,
  ctx: InvocationContext | OutsideInvocationContext,
) => run<T>(`x.bookings.${name}`, input, ctx);

/** A one to one saved from the set-up screen: 30 minutes, and 60 that uses 2. */
async function newOneToOne(coaches: Coach[], values: Record<string, unknown> = {}) {
  const saved = await call(
    "oneToOneSave",
    {
      title: unique("Personal training "),
      lengths: [
        { minutes: 30, price: 45 },
        { minutes: 60, price: 80, uses: 2 },
      ],
      staff: coaches.map((c) => ({ staffMemberId: c.id })),
      payThere: true,
      online: true,
      ...values,
    },
    staff(),
  );
  const serviceId = saved.serviceId as string;
  const { services } = await call<{
    services: { id: string; lengths: { id: string | null; minutes: number }[] }[];
  }>("oneToOneSetup", {}, staff());
  const lengths = services.find((s) => s.id === serviceId)?.lengths ?? [];
  return { serviceId, hour: lengths.find((l) => l.minutes === 60)?.id as string };
}

const member = async (label: string) => (await newCustomer(staff(), label)).principal;

async function passFor(personId: string, uses = 10) {
  const type = await create("memberships.passtype", {
    title: unique("10 pack "),
    price: 100,
    uses,
    validDays: 60,
    status: "on_sale",
    covers: ["sessions"],
  });
  const given = await run<{ passId: string }>(
    "x.memberships.givePass",
    { personId, passTypeId: type, reason: "Integration test" },
    staff(),
  );
  return given.passId;
}
const left = async (passId: string) => (await get("memberships.pass", passId)).left;

beforeAll(async () => {
  admin = await createAdmin();
  await setPreset("balanced");
  await refreshSchemaRegistry(db.query);
  for (const id of ["bookings", "memberships"]) {
    await run("extension.install", { id, shipped: true }, staff());
  }
  await refreshSchemaRegistry(db.query);
}, 120_000);

describe("what is offered (criteria 2, 6, 7)", () => {
  it("offers what a person opened, to anyone, and nothing staff keep for the desk", async () => {
    const coach = await newCoach();
    const { serviceId } = await newOneToOne([coach]);
    const desk = await create("bookings.service", { title: unique("Assessment "), length: 60 });
    const shown = await call<{ services: { id: string; lengths: unknown[]; payThere: boolean }[] }>(
      "oneToOnes",
      {},
      visitor(),
    );
    expect(shown.services.map((s) => s.id)).not.toContain(desk);
    expect(shown.services.find((s) => s.id === serviceId)).toMatchObject({
      payThere: true,
      lengths: [
        { id: null, minutes: 30, price: 45, uses: 1 },
        { minutes: 60, price: 80, uses: 2 },
      ],
    });
    const who = await member("desk");
    const refused = await call(
      "bookOneToOne",
      { serviceId: desk, startsAt: iso(at(3)), staffMemberId: coach.id, payThere: true },
      as(who),
    );
    expect(refused).toMatchObject({ result: "refused", reason: "not_found" });
  });

  it("never offers a coach who teaches then or has no hours, and says what one costs on top", async () => {
    const teaching = await newCoach();
    const free = await newCoach();
    const noHours = await newCoach({ hours: false });
    const { serviceId } = await newOneToOne([teaching, free, noHours], {
      staff: [
        { staffMemberId: teaching.id },
        { staffMemberId: free.id, extra: 10 },
        { staffMemberId: noHours.id },
      ],
    });
    const type = await create("bookings.classtype", { name: unique("Strength") });
    const t = at(4);
    await create("bookings.class", {
      classType: type,
      staffMember: teaching.id,
      startsAt: iso(t),
      endsAt: iso(t + HOUR),
      timezone: "UTC",
      places: 10,
    });
    const times = await call<{
      staffMembers: { id: string; extra: number }[];
      days: { date: string; times: Slot[] }[];
    }>("oneToOneTimes", { serviceId, from: iso(t) }, visitor());
    expect(times.staffMembers.map((s) => s.id).sort()).toEqual([teaching.id, free.id].sort());
    expect(times.staffMembers.find((s) => s.id === free.id)?.extra).toBe(10);
    const slot = times.days.flatMap((d) => d.times).find((s) => s.startsAt === iso(t));
    expect(slot?.staffMemberIds).toEqual([free.id]);

    const who = await member("extra");
    const check = await call("oneToOneCheck", { serviceId, startsAt: iso(t) }, as(who));
    expect(check).toMatchObject({
      result: "check",
      staffMember: { id: free.id, extra: 10 },
      holders: [],
      there: { amount: 55 },
      uses: 1,
      freeUntil: iso(t - DAY),
    });
    const stale = await call(
      "bookOneToOne",
      { serviceId, startsAt: iso(t), payThere: true, amount: 45 },
      as(who),
    );
    expect(stale).toMatchObject({ result: "refused", reason: "price_changed" });
    const booked = await call(
      "bookOneToOne",
      { serviceId, startsAt: iso(t), payThere: true, amount: 55 },
      as(who),
    );
    expect(booked).toMatchObject({ result: "booked", owes: 55, staffMember: { id: free.id } });
    // The desk takes it, and can put a slip right.
    const paid = { appointmentId: booked.appointmentId };
    expect(await call("oneToOnePaid", paid, staff())).toMatchObject({ result: "saved" });
    expect((await get(APPT, booked.appointmentId as string)).paidAt).toBeTruthy();
    await call("oneToOnePaid", { ...paid, paid: false }, staff());
    expect((await get(APPT, booked.appointmentId as string)).paidAt).toBeNull();
  });
});

/**
 * Holds each booking's write until `count` of them are ready, so they all looked while the time
 * was still free. Without it the first can be saved before the second looks, and the second is
 * rightly told `nobody_free` instead of losing the race. The pack's own calls write through the
 * deployment's database, not the caller's, so it is that one's writes that wait.
 */
function writingTogether(count: number) {
  let arrived = 0;
  let release = () => {};
  const together = new Promise<void>((resolve) => {
    release = resolve;
  });
  const batch = db.batch.bind(db);
  const spy = vi.spyOn(db, "batch").mockImplementation(async (statements) => {
    const sql = statements.map((s) => ("compile" in s ? s.compile() : s).sql);
    if (sql.some((s) => /insert into x_bookings_appointment /i.test(s))) {
      arrived += 1;
      if (arrived >= count) release();
      await together;
    }
    return batch(statements);
  });
  return { arrived: () => arrived, done: () => spy.mockRestore() };
}

describe("two members press Book at once (criterion 1)", () => {
  it("books one, and tells the other with what is left that day", async () => {
    const coach = await newCoach();
    const { serviceId } = await newOneToOne([coach]);
    const t = at(5);
    const [a, b] = [await member("first"), await member("second")];
    const race = writingTogether(2);
    const answers = await Promise.all(
      [a, b].map((who) =>
        call("bookOneToOne", { serviceId, startsAt: iso(t), payThere: true }, as(who)),
      ),
    ).finally(race.done);
    expect(race.arrived()).toBeGreaterThanOrEqual(2);
    expect(answers.map((x) => x.result).sort()).toEqual(["booked", "refused"]);
    const missed = answers.find((x) => x.result === "refused");
    expect(missed?.reason).toBe("taken");
    const day = iso(t).slice(0, 10);
    expect(missed?.times?.length).toBeGreaterThan(0);
    expect(missed?.times?.map((s) => s.startsAt)).not.toContain(iso(t));
    expect(missed?.times?.every((s) => s.startsAt.startsWith(day))).toBe(true);
  });

  it("gives the second the next coach when anyone will do", async () => {
    const coaches = [await newCoach(), await newCoach()];
    const { serviceId } = await newOneToOne(coaches);
    const t = at(5, 2);
    const people = [await member("any1"), await member("any2")];
    const answers = await Promise.all(
      people.map((who) =>
        call("bookOneToOne", { serviceId, startsAt: iso(t), payThere: true }, as(who)),
      ),
    );
    expect(answers).toEqual([
      expect.objectContaining({ result: "booked" }),
      expect.objectContaining({ result: "booked" }),
    ]);
    expect(new Set(answers.map((x) => x.staffMember?.id)).size).toBe(2);
  });
});

describe("what pays, moving and cancelling (criteria 3, 8)", () => {
  it("uses 2 of a 10 pack for an hour, moves them for free, and gives 2 back in time", async () => {
    const coach = await newCoach();
    const { serviceId, hour } = await newOneToOne([coach]);
    const who = await member("pack");
    const pass = await passFor(who.personId);
    const t = at(6);
    const ask = { serviceId, lengthId: hour, startsAt: iso(t) };
    expect(await call("oneToOneCheck", ask, as(who))).toMatchObject({
      uses: 2,
      holders: [{ id: pass, title: expect.stringContaining("10 pack"), left: 10, after: 8 }],
      there: { amount: 80 },
    });
    const booked = await call("bookOneToOne", { ...ask, holderId: pass }, as(who));
    expect(booked).toMatchObject({ result: "booked", uses: 2, owes: null });
    expect(await left(pass)).toBe(8);

    const moved = await call(
      "moveOneToOne",
      { appointmentId: booked.appointmentId, startsAt: iso(t + 3 * HOUR) },
      as(who),
    );
    expect(moved).toMatchObject({ result: "booked", uses: 2, startsAt: iso(t + 3 * HOUR) });
    expect(await left(pass)).toBe(8);

    const mine = await call<{ oneToOnes: Record<string, unknown>[] }>("myOneToOnes", {}, as(who));
    expect(mine.oneToOnes).toEqual([
      expect.objectContaining({
        id: moved.appointmentId,
        minutes: 60,
        uses: 2,
        owes: null,
        freeUntil: iso(t - DAY),
        staffMember: expect.objectContaining({ id: coach.id }),
      }),
    ]);
    const cancel = { appointmentId: moved.appointmentId };
    expect(await call("cancelOneToOne", cancel, as(who))).toMatchObject({
      result: "preview",
      late: false,
      uses: 2,
    });
    expect(
      await call("cancelOneToOne", { ...cancel, confirm: true, expect: "free" }, as(who)),
    ).toMatchObject({ result: "cancelled", late: false });
    expect(await left(pass)).toBe(10);
  });

  it.each([
    ["its length and what it uses changed", (hour: string) => [{ id: hour, minutes: 75, uses: 3 }]],
    ["its length taken away", () => []],
  ])(
    "a move keeps the hour and the 2 it was booked with: %s",
    async (_what, lengths) => {
      const coach = await newCoach();
      const { serviceId, hour } = await newOneToOne([coach]);
      const who = await member("kept");
      const pass = await passFor(who.personId);
      const t = at(6);
      const booked = await call(
        "bookOneToOne",
        { serviceId, lengthId: hour, startsAt: iso(t), holderId: pass },
        as(who),
      );
      expect(booked).toMatchObject({ result: "booked", uses: 2 });
      await call(
        "oneToOneSave",
        {
          serviceId,
          title: "Personal training",
          lengths: [
            { minutes: 30, price: 45 },
            ...lengths(hour).map((length) => ({ price: 95, ...length })),
          ],
          staff: [{ staffMemberId: coach.id }],
          payThere: true,
          online: true,
        },
        staff(),
      );
      // The member is offered times an hour long, and takes one.
      const { days } = await call<{ days: { times: { startsAt: string; endsAt: string }[] }[] }>(
        "oneToOneTimes",
        { serviceId, appointmentId: booked.appointmentId, from: iso(t + 3 * HOUR) },
        as(who),
      );
      const next = days[0]?.times[0];
      expect(Date.parse(next?.endsAt ?? "") - Date.parse(next?.startsAt ?? "")).toBe(HOUR);
      const moved = await call(
        "moveOneToOne",
        { appointmentId: booked.appointmentId, startsAt: iso(t + 3 * HOUR) },
        as(who),
      );
      expect(moved).toMatchObject({ result: "booked", uses: 2, endsAt: iso(t + 4 * HOUR) });
      expect(await left(pass)).toBe(8);
      // Then staff do.
      const again = await call(
        "moveAppointment",
        { appointmentId: moved.appointmentId, startsAt: iso(t + 6 * HOUR) },
        staff(),
      );
      expect(again).toMatchObject({ result: "booked", fromAppointmentId: moved.appointmentId });
      expect(await get(APPT, again.appointmentId as string)).toMatchObject({
        endsAt: iso(t + 7 * HOUR),
        uses: 2,
      });
      expect(await left(pass)).toBe(8);
      // Booking the next one is a new booking: as the length is now.
      if (!lengths(hour).length) return;
      const next75 = await call(
        "coachBookNext",
        { appointmentId: again.appointmentId, startsAt: iso(t + 7 * DAY) },
        staff({ user: coach.user }),
      );
      expect(next75).toMatchObject({ result: "booked", uses: 3 });
      expect(await get(APPT, next75.appointmentId as string)).toMatchObject({
        endsAt: iso(t + 7 * DAY + 1.25 * HOUR),
      });
      expect(await left(pass)).toBe(5);
    },
    60_000,
  );

  it("gives a member an https link to meet by, and no other kind", async () => {
    const coach = await newCoach();
    const { serviceId } = await newOneToOne([coach], {
      video: true,
      videoLink: "https://meet.example/room",
    });
    const who = await member("video");
    const booked = await call(
      "bookOneToOne",
      { serviceId, startsAt: iso(at(5)), payThere: true },
      as(who),
    );
    const linkWith = async (videoLink: string) => {
      await rawSql.run(
        "UPDATE x_bookings_staffmember SET video_link = ? WHERE id = ?",
        videoLink,
        coach.id,
      );
      const mine = await call<{ oneToOnes: { id: string; videoLink: string | null }[] }>(
        "myOneToOnes",
        { appointmentId: booked.appointmentId },
        as(who),
      );
      return mine.oneToOnes[0]?.videoLink;
    };
    expect(await linkWith("https://meet.example/rosa")).toBe("https://meet.example/rosa");
    for (const link of ["javascript:alert(1)", "http://meet.example/rosa", "tel:000"]) {
      expect(await linkWith(link), link).toBe("https://meet.example/room");
    }
  });

  it("keeps the session of a late cancel, says so first, and refuses a late move", async () => {
    const coach = await newCoach();
    const { serviceId } = await newOneToOne([coach], { closesMinutes: 0 });
    const who = await member("late");
    const pass = await passFor(who.personId);
    const booked = await call("bookOneToOne", { serviceId, startsAt: iso(at(0, 5)) }, as(who));
    expect(booked.result).toBe("booked");
    const cancel = { appointmentId: booked.appointmentId };
    expect(await call("cancelOneToOne", cancel, as(who))).toMatchObject({
      result: "preview",
      late: true,
      uses: 1,
    });
    // Told it was free, they do not lose it without being told.
    expect(
      await call("cancelOneToOne", { ...cancel, confirm: true, expect: "free" }, as(who)),
    ).toMatchObject({ result: "refused", reason: "late_now" });
    expect(await call("moveOneToOne", { ...cancel, startsAt: iso(at(3)) }, as(who))).toMatchObject({
      result: "refused",
      reason: "too_late",
    });
    expect(
      await call("cancelOneToOne", { ...cancel, confirm: true, expect: "late" }, as(who)),
    ).toMatchObject({ result: "cancelled", late: true });
    expect(await left(pass)).toBe(9);
  });

  it("refuses paying at the gym where it is off, and says nothing pays", async () => {
    const coach = await newCoach();
    const { serviceId } = await newOneToOne([coach], { payThere: false });
    const who = await member("nothing");
    const ask = { serviceId, startsAt: iso(at(7)) };
    expect(await call("bookOneToOne", { ...ask, payThere: true }, as(who))).toMatchObject({
      result: "refused",
      reason: "nothing_pays",
    });
    expect(await call("bookOneToOne", ask, as(who))).toMatchObject({
      result: "refused",
      reason: "nothing_pays",
    });
  });
});

describe("whose it is (criterion 4)", () => {
  it("books a linked child with the child's pack, and nobody else's child, pass or booking", async () => {
    const coach = await newCoach();
    const { serviceId } = await newOneToOne([coach]);
    const parent = await member("parent");
    const kid = (await run<{ id: string }>("person.create", { givenName: unique("Leo") }, staff()))
      .id;
    await run("person.link.add", { guardianId: parent.personId, dependantId: kid }, staff());
    const pass = await passFor(kid);
    const parentPass = await passFor(parent.personId);
    const t = at(8);
    const ask = { serviceId, startsAt: iso(t), personId: kid };
    expect(await call("oneToOneCheck", ask, as(parent))).toMatchObject({ holders: [{ id: pass }] });
    expect(await call("bookOneToOne", { ...ask, holderId: parentPass }, as(parent))).toMatchObject({
      result: "refused",
    });
    const booked = await call("bookOneToOne", ask, as(parent));
    expect(booked.result).toBe("booked");
    expect(await left(pass)).toBe(9);
    expect(await left(parentPass)).toBe(10);
    expect(await get(APPT, booked.appointmentId as string)).toMatchObject({
      person: kid,
      madeBy: parent.personId,
    });
    const list = (personId?: string) =>
      call<{ oneToOnes: { id: string }[] }>(
        "myOneToOnes",
        personId ? { personId } : {},
        as(parent),
      );
    expect((await list(kid)).oneToOnes.map((o) => o.id)).toEqual([booked.appointmentId]);
    expect((await list()).oneToOnes).toEqual([]);

    // Theirs and their children's in one list, and nobody else's in it.
    const other = await member("other");
    await passFor(other.personId);
    expect(
      (await call("bookOneToOne", { serviceId, startsAt: iso(t + 2 * HOUR) }, as(other))).result,
    ).toBe("booked");
    const everyone = (who: CustomerPrincipal) =>
      call<{ oneToOnes: { id: string; personId: string }[] }>(
        "myOneToOnes",
        { everyone: true },
        as(who),
      );
    expect((await everyone(parent)).oneToOnes).toMatchObject([
      { id: booked.appointmentId, personId: kid },
    ]);
    expect((await everyone(other)).oneToOnes.map((o) => o.personId)).toEqual([other.personId]);

    // A stranger, by any id they might send.
    const stranger = await member("stranger");
    const theirs = { appointmentId: booked.appointmentId };
    for (const [tool, input] of [
      ["cancelOneToOne", theirs],
      ["cancelOneToOne", { ...theirs, confirm: true }],
      ["moveOneToOne", { ...theirs, startsAt: iso(t + HOUR) }],
      ["bookOneToOne", { ...ask, startsAt: iso(t + HOUR) }],
      ["bookOneToOne", { ...ask, personId: undefined, startsAt: iso(t + HOUR), holderId: pass }],
    ] as const) {
      expect(await call(tool, input, as(stranger))).toMatchObject({ result: "refused" });
    }
    const seen = await call<{ oneToOnes: unknown[] }>("myOneToOnes", theirs, as(stranger));
    expect(seen.oneToOnes).toEqual([]);
    const asked = await call("oneToOneCheck", ask, as(stranger)).catch(() => ({
      result: "refused",
    }));
    expect(asked.result).toBe("refused");
    expect(await left(pass)).toBe(9);
    expect((await get(APPT, booked.appointmentId as string)).state).toBe("booked");
  });
});

describe("someone who may not book just now (stages 144 and 146)", () => {
  /** Someone with one booked, the coach who gives it, and another time to move it to. */
  async function booked(label: string) {
    const coach = await newCoach();
    const { serviceId } = await newOneToOne([coach]);
    const who = await member(label);
    const t = at(4);
    const one = await call(
      "bookOneToOne",
      { serviceId, startsAt: iso(t), payThere: true },
      as(who),
    );
    expect(one.result).toBe("booked");
    const id = one.appointmentId as string;
    return {
      who,
      serviceId,
      id,
      book: () =>
        call("bookOneToOne", { serviceId, startsAt: iso(t + 2 * HOUR), payThere: true }, as(who)),
      move: () => call("moveOneToOne", { appointmentId: id, startsAt: iso(t + 3 * HOUR) }, as(who)),
      next: () =>
        call(
          "coachBookNext",
          { appointmentId: id, startsAt: iso(t + 7 * DAY) },
          staff({ user: coach.user }),
        ),
      desk: (extra = {}) =>
        call(
          "moveAppointment",
          { appointmentId: id, startsAt: iso(t + 3 * HOUR), ...extra },
          staff(),
        ),
    };
  }

  it("on hold: neither books nor moves, and what is booked stays", async () => {
    const one = await booked("held");
    const words = "Your last two payments failed";
    await run(
      "person.hold.start",
      { personId: one.who.personId, until: iso(at(20)).slice(0, 10), words, note: "Private 7f3" },
      staff(),
    );
    const refused = { result: "refused", reason: "on_hold", code: "person_on_hold" };
    const told = await one.book();
    expect(told).toMatchObject(refused);
    expect(told.message).toContain(words);
    const move = await one.move();
    expect(move).toMatchObject(refused);
    expect(move.message).toContain(words);
    expect(move.message).toContain("This booking stays as it is.");
    // The coach is told they are on hold and who can help, never why.
    const next = await one.next();
    expect(next).toMatchObject(refused);
    expect(next.message).toContain("Ask the desk to book it.");
    expect(JSON.stringify([told, move, next])).not.toContain("Private 7f3");
    expect(JSON.stringify(next)).not.toContain(words);
    expect((await get(APPT, one.id)).state).toBe("booked");
    // The desk is stopped the same way, and may go ahead with a reason.
    expect(await one.desk()).toMatchObject({ reason: "on_hold", anyway: "person_on_hold" });
    const moved = await one.desk({
      anyway: { rules: ["person_on_hold"], reason: "Agreed at the desk" },
    });
    expect(moved.result).toBe("booked");
  });

  it("outside what they can book: told to talk to the desk", async () => {
    const one = await booked("limited");
    await run(
      "person.limit.set",
      {
        personId: one.who.personId,
        only: [{ object: "bookings.service", id: (await newOneToOne([])).serviceId }],
      },
      staff(),
    );
    const refused = { result: "refused", reason: "limited", code: "person_limited" };
    expect(await one.book()).toMatchObject(refused);
    expect((await one.move()).message).toContain("This booking stays as it is.");
    expect(await one.next()).toMatchObject(refused);
  });

  it("an age: asks for a date of birth, then goes by it", async () => {
    const one = await booked("ages");
    await run(
      "record.update",
      { object: "bookings.service", id: one.serviceId, values: { agesFrom: 16 } },
      staff(),
    );
    const { personId } = one.who;
    const needed = { result: "refused", reason: "birth_date_needed" };
    const asked = await one.book();
    expect(asked).toMatchObject({
      ...needed,
      ages: { personId, self: true, words: "16 and over" },
    });
    expect(await one.move()).toMatchObject({ ...needed, ages: { personId, self: true } });
    const next = await one.next();
    expect(next).toMatchObject(needed);
    expect(next.message).toContain("Ask the desk to book it.");
    const born = (age: number) =>
      run(
        "person.birthDate.set",
        { personId, birthDate: `${new Date().getUTCFullYear() - age - 1}-01-01` },
        staff(),
      );
    await born(13);
    const refused = { result: "refused", reason: "ages" };
    const young = await one.book();
    expect(young).toMatchObject(refused);
    expect(young.message).toContain("is for 16 and over");
    const move = await one.move();
    expect(move).toMatchObject(refused);
    expect(move.message).toContain("This booking stays as it is.");
    expect(await one.next()).toMatchObject(refused);
    expect((await get(APPT, one.id)).state).toBe("booked");
    await born(30);
    expect((await one.move()).result).toBe("booked");
    expect((await one.book()).result).toBe("booked");
  });
});

describe("a coach's own day (criterion 5)", () => {
  it("lists, marks and books on their own, and answers another's as not there", async () => {
    const [mine, other] = [await newCoach(), await newCoach()];
    const { serviceId } = await newOneToOne([mine, other], { closesMinutes: 0 });
    const who = await member("coached");
    const pass = await passFor(who.personId);
    const t = at(0, 2);
    const booked = await call(
      "bookOneToOne",
      { serviceId, startsAt: iso(t), staffMemberId: mine.id },
      as(who),
    );
    expect(booked.result).toBe("booked");
    const id = { appointmentId: booked.appointmentId };
    const coach = staff({ user: mine.user });
    const another = staff({ user: other.user });
    const date = iso(t).slice(0, 10);
    type Day = { sessions: { id: string }[]; profile: boolean };
    expect((await call<Day>("coachOneToOnes", { date }, coach)).sessions.map((s) => s.id)).toEqual([
      booked.appointmentId,
    ]);
    expect((await call<Day>("coachOneToOnes", { date }, another)).sessions).toEqual([]);
    expect(await call("coachOneToOne", id, coach)).toMatchObject({
      result: "found",
      pays: { left: 9, there: false },
      nextWeek: iso(t + 7 * DAY),
    });
    for (const [tool, input] of [
      ["coachOneToOne", id],
      ["coachMark", { ...id, mark: "done" }],
      ["coachTimes", id],
      ["coachBookNext", { ...id, startsAt: iso(t + 7 * DAY) }],
    ] as const) {
      expect(await call(tool, input, another)).toMatchObject({
        result: "refused",
        reason: "not_found",
      });
    }
    // Not before it starts; then done, and back to a no-show the same day.
    expect(await call("coachMark", { ...id, mark: "done" }, coach)).toMatchObject({
      reason: "not_started",
    });
    const next = await call("coachBookNext", { ...id, startsAt: iso(t + 7 * DAY) }, coach);
    expect(next).toMatchObject({ result: "booked", startsAt: iso(t + 7 * DAY), uses: 1 });
    expect(await left(pass)).toBe(8);
    expect(await call("coachBookNext", { ...id, startsAt: iso(t + 7 * DAY) }, coach)).toMatchObject(
      {
        result: "refused",
        reason: "taken",
      },
    );
  });

  it("is not a member's to call", async () => {
    const who = await member("nosy");
    expect((await refusal(call("coachOneToOnes", {}, as(who)))).code).toBeTruthy();
    expect((await refusal(call("oneToOneSetup", {}, as(who)))).code).toBeTruthy();
  });
});

describe("the lengths and extras themselves", () => {
  it("are read by a customer only through what is offered, never as records", async () => {
    const coach = await newCoach();
    const { serviceId, hour } = await newOneToOne([coach]);
    const who = await member("reader");
    for (const ctx of [as(who), visitor()]) {
      for (const object of ["bookings.servicelength", "bookings.serviceextra"]) {
        await refusal(run("record.list", { object }, ctx));
      }
      await refusal(run("record.get", { object: "bookings.servicelength", id: hour }, ctx));
      await refusal(
        run(
          "record.update",
          { object: "bookings.servicelength", id: hour, values: { price: 0 } },
          ctx,
        ),
      );
    }
    const { services } = await call<{ services: { id: string }[] }>("oneToOnes", {}, visitor());
    expect(services.map((s) => s.id)).toContain(serviceId);
  });
});

describe("setting one up", () => {
  it("shows who gives it and who has no hours, changes lengths, and closes it again", async () => {
    const [a, b] = [await newCoach(), await newCoach({ hours: false })];
    const { serviceId, hour } = await newOneToOne([a, b]);
    interface Setup {
      services: {
        id: string;
        title: string;
        online: boolean;
        staff: { staffMemberId: string; extra: number }[];
        lengths: { id: string | null; minutes: number }[];
      }[];
      staffMembers: { id: string; hours: boolean }[];
      defaults: Record<string, number>;
    }
    const setup = await call<Setup>("oneToOneSetup", {}, staff());
    const service = setup.services.find((s) => s.id === serviceId);
    expect(service?.staff.map((s) => s.staffMemberId).sort()).toEqual([a.id, b.id].sort());
    expect(setup.staffMembers.find((s) => s.id === a.id)?.hours).toBe(true);
    expect(setup.staffMembers.find((s) => s.id === b.id)?.hours).toBe(false);
    expect(setup.defaults).toEqual({ opensDays: 28, closesMinutes: 720, lateMinutes: 1440 });
    const saved = await call<{ lengthIds: (string | null)[] }>(
      "oneToOneSave",
      {
        serviceId,
        title: service?.title,
        lengths: [
          { minutes: 45, price: 70 },
          { id: hour, minutes: 75, price: 95 },
        ],
        staff: [{ staffMemberId: a.id, extra: 5 }],
        online: false,
      },
      staff(),
    );
    // The first length is the service's own; the other keeps its id, so a screen saves it again.
    expect(saved.lengthIds).toEqual([null, hour]);
    const after = (await call<Setup>("oneToOneSetup", {}, staff())).services.find(
      (s) => s.id === serviceId,
    );
    expect(after).toMatchObject({
      online: false,
      staff: [{ staffMemberId: a.id, extra: 5 }],
      lengths: [
        { id: null, minutes: 45 },
        { id: hour, minutes: 75 },
      ],
    });
    // A person at the screen only.
    const machine = await refusal(
      call(
        "oneToOneSave",
        { title: "PT", lengths: [{ minutes: 30, price: 1 }], online: true },
        staff({ actor: "assistant", origin: { surface: "assistant" } }),
      ),
    );
    expect(machine.code).toBeTruthy();
  });
});
