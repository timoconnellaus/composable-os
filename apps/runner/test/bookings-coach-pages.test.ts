// Stage 186 (ADR 2462): a page about each coach, in the real host and sandbox with the shipped
// Bookings and Rostering packs. What matters: members and visitors read who a coach is, what they
// teach and the names of the certificates they chose to show, and never a date, a number or a
// file; a coach changes only their own words, which wait for somebody's yes when the business says
// so; and a business that turns the pages off has none.
//
// Clocks: a tool's own calls read the real clock, so the times are placed from now.
import {
  type ActingUser,
  type CustomerPrincipal,
  type ExtensionHost,
  type InvocationContext,
  type OutsideInvocationContext,
  refreshSchemaRegistry,
} from "@composable-os/core";
import { beforeAll, describe, expect, it } from "vitest";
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

const PACKS = ["bookings", "rostering"] as const;
const files = Object.fromEntries(PACKS.map((id) => [id, packFiles(id)]));
const shippedHost: ExtensionHost = {
  ...host,
  shipped: async () => [
    ...(await host.shipped()),
    ...PACKS.map((id) => ({ id, version: "0.1.0" })),
  ],
  commitShipped: (id) =>
    files[id]
      ? host.commit({
          id,
          files: files[id],
          message: `Shipped ${id} 0.1.0`,
          author: { name: "Composable OS", email: "release@composableos.dev" },
        })
      : host.commitShipped(id),
};

const HOUR = 3_600_000;
const DAY = 24 * HOUR;
let admin: ActingUser;

const staff = (user: ActingUser = admin): InvocationContext => ({
  actor: "human",
  user,
  origin: { surface: "ui" },
  db,
  extensionHost: shippedHost,
});
const outside = (principal: CustomerPrincipal | { kind: "public" }): OutsideInvocationContext => ({
  principal,
  db,
  extensionHost: shippedHost,
});
const visitor = outside({ kind: "public" });
type Ctx = InvocationContext | OutsideInvocationContext;

const create = async (object: string, values: Record<string, unknown>) =>
  (await run<{ id: string }>("record.create", { object, values }, staff())).id;
const settings = (values: Record<string, unknown>) =>
  run("extensionSettings.update", { extension: "bookings", values }, staff());
/** A whole hour `days` days from now. */
const at = (days: number) =>
  new Date(Math.ceil(Date.now() / HOUR) * HOUR + days * DAY).toISOString();
/** A day from today's, by the clock and not by `at`, which in a day's last hour is already tomorrow. */
const dateAt = (days: number) => new Date(Date.now() + days * DAY).toISOString().slice(0, 10);

/** An account that holds the coach's role and no more, as an admin gives it. */
async function coachAccount(): Promise<ActingUser> {
  const user = await createMember();
  await run("user.setPackRole", { id: user.id, role: "bookings.staffmember" }, staff());
  return { ...user, role: "viewer" };
}
async function newCoach(values: Record<string, unknown> = {}) {
  const user = await coachAccount();
  const id = await create("bookings.staffmember", {
    name: unique("Mei "),
    user: user.id,
    bio: "Ten years of reformer.",
    ...values,
  });
  return { user, id };
}
async function newClass(coach: { id: string } | null, days: number, typeId?: string) {
  const type =
    typeId ?? (await create("bookings.classtype", { name: unique("Reformer "), stream: null }));
  const startsAt = at(days);
  const id = await create("bookings.class", {
    classType: type,
    startsAt,
    endsAt: new Date(Date.parse(startsAt) + HOUR).toISOString(),
    ...(coach ? { staffMember: coach.id } : {}),
    places: 8,
  });
  return { id, type, startsAt };
}

interface Page {
  name: string;
  words: string | null;
  certificates: string[];
  teaches: { title: string; slots: { weekdays: number[]; time: string }[] }[];
  next: { id: string }[];
  oneToOnes: { title: string }[];
}
const pageOf = async (id: string, ctx: Ctx = visitor) =>
  (await run<{ page: Page | null }>("x.bookings.coachPage", { staffMemberId: id }, ctx)).page;
const listed = async (ctx: Ctx = visitor) =>
  (await run<{ coaches: { id: string }[] }>("x.bookings.coaches", {}, ctx)).coaches.map(
    (c) => c.id,
  );

/** A certificate of an account's, checked by the admin and shown by its holder. */
async function certificateFor(user: ActingUser, name: string, until: string, shown = true) {
  const asked = await run<{ id: string }>(
    "x.rostering.certificateSave",
    { name, needs: [], needed: true, lastsMonths: 12 },
    staff(),
  );
  const held = await run<{ id: string }>(
    "x.rostering.certificateHold",
    { account: user.id, certificate: asked.id, number: "SECRET-77", from: dateAt(-30), until },
    staff(),
  );
  if (shown) {
    await run("x.rostering.certificateShow", { id: held.id, shown: true }, staff(user));
  }
  return { asked: asked.id, held: held.id };
}

beforeAll(async () => {
  admin = await createAdmin();
  await setPreset("balanced");
  await refreshSchemaRegistry(db.query);
  for (const id of PACKS) await run("extension.install", { id, shipped: true }, staff());
  await refreshSchemaRegistry(db.query);
}, 120_000);

describe("what members read", () => {
  it("says who they are, what they teach and their next classes, to anyone", async () => {
    const coach = await newCoach();
    const first = await newClass(coach, 1);
    await newClass(coach, 2, first.type);
    const { principal } = await newCustomer(staff(), "reader");
    for (const ctx of [visitor, outside(principal)]) {
      expect(await listed(ctx)).toContain(coach.id);
      const page = await pageOf(coach.id, ctx);
      expect(page).toMatchObject({ words: "Ten years of reformer.", certificates: [] });
      expect(page?.next.map((c) => c.id)[0]).toBe(first.id);
      expect(page?.teaches).toHaveLength(1);
      expect(page?.teaches[0]?.slots.flatMap((s) => s.weekdays)).toHaveLength(2);
    }
  });

  it("names a certificate they chose to show, and never its date, number or file", async () => {
    const coach = await newCoach();
    const name = unique("First aid ");
    await certificateFor(coach.user, name, dateAt(90));
    const hidden = unique("Police check ");
    await certificateFor(coach.user, hidden, dateAt(90), false);
    const said = JSON.stringify(await pageOf(coach.id));
    expect(said).toContain(name);
    expect(said).not.toContain(hidden);
    expect(said).not.toContain("SECRET-77");
    expect(said).not.toContain(dateAt(90));
    // Nor by any other way a member has.
    const { principal } = await newCustomer(staff(), "nosy");
    for (const [op, input] of [
      ["x.rostering.certificatesPerson", { account: coach.user.id }],
      ["x.rostering.certificatesTeam", {}],
      ["staffing.certificates.shown", { object: "bookings.staffmember", ids: [coach.id] }],
      ["extensionSettings.mine", {}],
    ] as const) {
      await refusal(run(op, input, outside(principal)));
      await refusal(run(op, input, visitor));
    }
  });

  it("leaves out a certificate that has run out", async () => {
    const coach = await newCoach();
    const name = unique("CPR ");
    await certificateFor(coach.user, name, dateAt(-1));
    expect((await pageOf(coach.id))?.certificates).toEqual([]);
  });

  it("has no page for somebody who has left, nor any once the pages are off", async () => {
    const gone = await newCoach({ active: false });
    const here = await newCoach();
    expect(await pageOf(gone.id)).toBeNull();
    expect(await listed()).not.toContain(gone.id);
    expect(await pageOf("not_a_coach")).toBeNull();
    await settings({ coachPages: "off" });
    try {
      expect(await listed()).toEqual([]);
      expect(await pageOf(here.id)).toBeNull();
    } finally {
      await settings({ coachPages: "on" });
    }
    expect(await pageOf(here.id)).not.toBeNull();
  });

  it("offers a one to one only while they have a free time for it", async () => {
    const coach = await newCoach();
    const title = unique("Personal training ");
    await run(
      "x.bookings.oneToOneSave",
      {
        title,
        lengths: [{ minutes: 30, price: 45 }],
        staff: [{ staffMemberId: coach.id }],
        payThere: true,
        online: true,
      },
      staff(),
    );
    expect((await pageOf(coach.id))?.oneToOnes).toEqual([]);
    await rawSql.run(
      "INSERT INTO core_staff_hours (id, account_id, kind, starts_at, ends_at, zone, set_by, set_at) VALUES (?, ?, 'extra', ?, ?, 'UTC', ?, ?)",
      unique("hrs_"),
      coach.user.id,
      at(-1),
      at(20),
      admin.id,
      new Date().toISOString(),
    );
    expect((await pageOf(coach.id))?.oneToOnes.map((o) => o.title)).toEqual([title]);
  });
});

describe("a coach's own words", () => {
  type Mine = { page: { id: string; words: string | null; waiting: string | null } | null };
  const mine = (user: ActingUser) => run<Mine>("x.bookings.myCoachPage", {}, staff(user));
  const write = (user: ActingUser, words: string) =>
    run<{ result: string }>("x.bookings.myCoachPageSave", { words }, staff(user));

  it("show at once unless the business checks them", async () => {
    const coach = await newCoach();
    expect(await write(coach.user, "Hello.")).toEqual({ result: "shown" });
    expect((await pageOf(coach.id))?.words).toBe("Hello.");
  });

  it("wait for somebody's yes where they are checked, and members read the old ones until then", async () => {
    await settings({ coachWords: "checked" });
    const coach = await newCoach();
    expect(await write(coach.user, "Reformer and rehab.")).toEqual({ result: "waiting" });
    expect((await mine(coach.user)).page).toMatchObject({
      id: coach.id,
      words: "Ten years of reformer.",
      waiting: "Reformer and rehab.",
    });
    expect(JSON.stringify(await pageOf(coach.id))).not.toContain("rehab");
    // Not their own to say yes to.
    const yes = { staffMemberId: coach.id, show: true, seen: "Reformer and rehab." };
    await refusal(run("x.bookings.coachWordsCheck", yes, staff(coach.user)));
    // Words changed since they were read are not shown.
    expect(
      await run("x.bookings.coachWordsCheck", { ...yes, seen: "Something else" }, staff()),
    ).toEqual({ result: "changed" });
    expect(await run("x.bookings.coachWordsCheck", yes, staff())).toEqual({ result: "shown" });
    expect((await pageOf(coach.id))?.words).toBe("Reformer and rehab.");
    expect((await mine(coach.user)).page?.waiting).toBeNull();
  });

  it("are kept off when somebody says no", async () => {
    const coach = await newCoach();
    await write(coach.user, "Buy my book.");
    await run(
      "x.bookings.coachWordsCheck",
      { staffMemberId: coach.id, show: false, seen: "Buy my book." },
      staff(),
    );
    expect((await pageOf(coach.id))?.words).toBe("Ten years of reformer.");
  });

  it("are only ever their own, and never a member's to read or write", async () => {
    const coach = await newCoach();
    const other = await newCoach();
    await write(coach.user, "Mine alone.");
    expect((await mine(other.user)).page).toMatchObject({ id: other.id, waiting: null });
    expect((await mine(await coachAccount())).page).toBeNull();
    // Not past the tool either: the profile is the business's record.
    await refusal(
      run(
        "record.update",
        { object: "bookings.staffmember", id: coach.id, values: { bio: "Straight in" } },
        staff(coach.user),
      ),
    );
    const { principal } = await newCustomer(staff(), "writer");
    for (const op of ["myCoachPage", "myCoachPageSave", "coachWords", "coachWordsCheck"]) {
      await refusal(run(`x.bookings.${op}`, {}, outside(principal)));
    }
  });
});

describe("a children's class and a check that runs out (Done when)", () => {
  it("can't be given to a coach whose check ends the day before, when it is set to can't", async () => {
    const coach = await newCoach();
    const lesson = await newClass(null, 9);
    const asked = await run<{ id: string }>(
      "x.rostering.certificateSave",
      {
        name: unique("Working with children check "),
        needs: [{ object: "bookings.classtype", id: lesson.type }],
        needed: true,
        lastsMonths: 60,
      },
      staff(),
    );
    const hold = (until: string) =>
      run(
        "x.rostering.certificateHold",
        { account: coach.user.id, certificate: asked.id, from: dateAt(-30), until },
        staff(),
      );
    const give = () =>
      run(
        "record.update",
        { object: "bookings.class", id: lesson.id, values: { staffMember: coach.id } },
        staff(),
      );
    await hold(dateAt(8));
    const rule = (certificateRule: string) =>
      run(
        "extensionSettings.update",
        { extension: "rostering", values: { certificateRule } },
        staff(),
      );
    await rule("block");
    try {
      expect((await refusal(give())).details).toMatchObject({ rule: "certificate" });
      await hold(dateAt(400));
      await give();
    } finally {
      await rule("warn");
    }
  });
});
