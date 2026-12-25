// Issue #909 (stage 93 step 20, ADR 1290), in the real host: a member's classToday answers by
// the weekly class their class was made by and the session number it runs, not with every
// session of the week. The owner's decision of 2026-12-22 (ADR 0402 amended): a member reads, of a
// class they booked, its `series` link; and of an active weekly class its identity and
// Programs' session number alone, never its coach, places, times, room or other classes.
import { type ActingUser, type CustomerPrincipal, newId } from "@composable-os/core";
import { beforeAll, describe, expect, it } from "vitest";
import { dateInZone } from "../../../packs/programs/timetable.ts";
import { rawSql } from "./database.ts";
import { createAdmin } from "./helpers.ts";
import {
  as,
  CLASSTYPE,
  create,
  createCustomer,
  EXERCISE,
  installPrograms,
  PROGRAM,
  refusal,
  run,
  staff,
  twoWeeks,
} from "./programs-fixture.ts";

const SERIES = "bookings.series";
const CLASS = "bookings.class";
const ZONE = "Australia/Sydney";
const DAY = 86_400_000;

let admin: ActingUser;
let coach: ActingUser; // a member of staff who runs classes
let classType: string;
let day: string; // a Monday a week or more ahead, in the gym's zone
let early: { series: string; klass: string }; // runs session 1
let late: { series: string; klass: string }; // runs session 2
let ended: { series: string; klass: string };
let ada: CustomerPrincipal; // booked into the early class
let ben: CustomerPrincipal; // booked into the late class
let cal: CustomerPrincipal; // booked into neither

interface Today {
  sessions: { name: string; number: number | null; date: string; series: string[] }[];
}
const today = (input: Record<string, unknown>, ctx: Parameters<typeof run>[2]) =>
  run<Today>("x.programs.classToday", { classTypeId: classType, date: day, ...input }, ctx);
/** Each session's plan (its label less the class's name and number) and the weekly classes running it. */
const names = (t: Today) => t.sessions.map((s) => [s.name.split(" · ").pop(), s.series]);

/** A weekly class on Mondays at `time`, running `sessionNumber`, with its classes made. */
async function weekly(time: string, sessionNumber: number) {
  const series = await create(admin, SERIES, {
    classType,
    weekdays: ["mon"],
    time,
    length: 60,
    places: 10,
    firstDate: day,
    timezone: ZONE,
    "programs.sessionNumber": sessionNumber,
  });
  for (let i = 0; i < 6; i++) {
    const out = await run<{ more: boolean }>(
      "recurring.generate",
      { object: SERIES, id: series },
      staff(admin, { actor: "automation" }),
    );
    if (!out.more) break;
  }
  const made = await run<{ items: { id: string; values: { startsAt: string } }[] }>(
    "record.list",
    { object: CLASS, filter: { field: "series", op: "eq", value: series }, limit: 100 },
    staff(admin),
  );
  const klass = made.items.find((c) => dateInZone(new Date(c.values.startsAt), ZONE) === day)?.id;
  if (!klass) throw new Error(`no class of ${time} on ${day}`);
  return { series, klass };
}

async function staffAccount(name: string): Promise<ActingUser> {
  const id = newId("user");
  const email = `${id}@example.com`;
  const now = new Date().toISOString();
  await rawSql.run(
    "INSERT INTO core_user (id, name, email, email_verified, created_at, updated_at, role) VALUES (?, ?, ?, TRUE, ?, ?, ?)",
    id,
    name,
    email,
    now,
    now,
    "member",
  );
  return { id, email, name, role: "member" };
}

const bookFor = async (who: CustomerPrincipal, classId: string) =>
  expect(
    (
      await run<{ result: string }>(
        "x.bookings.bookFor",
        // The class is over a week ahead, before bookings open: the desk books it anyway.
        { classId, personId: who.personId, paidAtDesk: true, anyway: { rules: ["not_open"] } },
        staff(admin),
      )
    ).result,
  ).toBe("booked");

beforeAll(async () => {
  admin = await createAdmin();
  await installPrograms(admin);
  await run("settings.update", { timezone: ZONE }, staff(admin));
  coach = await staffAccount("Coach Sam");
  // A Monday at least a week ahead in the gym's zone: inside the weekly classes' horizon.
  day = dateInZone(new Date(Date.now() + 7 * DAY), ZONE);
  while (new Date(`${day}T12:00:00Z`).getUTCDay() !== 1) {
    day = dateInZone(new Date(Date.parse(`${day}T12:00:00Z`) + DAY), "UTC");
  }
  const bank = {
    pike: await create(admin, EXERCISE, { name: "Pike press", measure: "reps" }),
    row: await create(admin, EXERCISE, { name: "Ring row", measure: "weight_reps" }),
  };
  // Two numbered sessions a week (Press 1, Pull 1), as a class program holds them.
  const layout = JSON.parse(
    JSON.stringify(twoWeeks(bank), (key, value) =>
      key === "day" || key === "load" ? undefined : value,
    ),
  );
  const program = await create(admin, PROGRAM, { title: "Strength", kind: "class", layout });
  classType = await create(admin, CLASSTYPE, { name: "Strength", order: 1 });
  // Queued, then published: its sessions are made.
  const queued = await run<{ programId: string }>(
    "x.programs.classNext",
    { classTypeId: classType, startDate: day, programId: program },
    staff(admin),
  );
  await run("record.publish", { object: PROGRAM, id: queued.programId }, staff(admin));
  await run("x.programs.classRefresh", { programId: queued.programId }, staff(admin));
  early = await weekly("06:00", 1);
  late = await weekly("18:00", 2);
  ended = await weekly("12:00", 1);
  ada = await createCustomer(admin, "ada");
  ben = await createCustomer(admin, "ben");
  cal = await createCustomer(admin, "cal");
  await bookFor(ada, early.klass);
  await bookFor(ben, late.klass);
  await run(
    "record.update",
    { object: SERIES, id: ended.series, values: { state: "ended" }, confirm: 1 },
    staff(admin),
  );
}, 180_000);

describe("what a member reads of a class's weekly class (issue #909, ADR 0402 amended 2026-12-22)", () => {
  it("a member reads the weekly class link of a class they booked, and its session number", async () => {
    const klass = await run<{ values: Record<string, unknown> }>(
      "my.get",
      { object: CLASS, id: early.klass },
      as(ada),
    );
    expect(klass.values.series).toBe(early.series);
    const series = await run<{ id: string; values: Record<string, unknown> }>(
      "my.get",
      { object: SERIES, id: early.series },
      as(ada),
    );
    expect(series.id).toBe(early.series);
    expect(series.values["programs.sessionNumber"]).toBe(1);
  });

  it("nothing else of the weekly class: not its coach, places, times, room, days or class type", async () => {
    const series = await run<{ values: Record<string, unknown> }>(
      "my.get",
      { object: SERIES, id: early.series },
      as(ada),
    );
    for (const field of [
      "title",
      "classType",
      "weekdays",
      "time",
      "length",
      "room",
      "staffMember",
      "places",
      "firstDate",
      "lastDate",
      "timezone",
      "state",
    ]) {
      expect(series.values, field).not.toHaveProperty(field);
    }
    // A member lists no weekly class by what they cannot read.
    expect(
      (
        await refusal(
          run(
            "my.list",
            { object: SERIES, filter: { field: "classType", op: "eq", value: classType } },
            as(ada),
          ),
        )
      ).code,
    ).toBe("invalid_input");
    // Listed, the active weekly classes are their ids and session numbers alone (ADR 0402's note).
    const listed = await run<{ items: { id: string; values: Record<string, unknown> }[] }>(
      "my.list",
      { object: SERIES, limit: 200 },
      as(ada),
    );
    const ids = listed.items.map((s) => s.id);
    expect(ids).toEqual(expect.arrayContaining([early.series, late.series]));
    expect(ids).not.toContain(ended.series);
    for (const s of listed.items) {
      expect(Object.keys(s.values).filter((k) => s.values[k] !== null)).toEqual(
        s.values["programs.sessionNumber"] === null ? [] : ["programs.sessionNumber"],
      );
    }
  });

  it("not the weekly class of a class they did not book, nor an ended one", async () => {
    // The late class is on the timetable for everyone: its link is not.
    const seen = await run<{ values: Record<string, unknown> }>(
      "my.get",
      { object: CLASS, id: late.klass },
      as(ada),
    );
    expect(seen.values.series ?? null).toBeNull();
    // An ended weekly class, and its cancelled class nobody booked, are not found.
    expect((await refusal(run("my.get", { object: SERIES, id: ended.series }, as(ada)))).code).toBe(
      "not_found",
    );
    expect((await refusal(run("my.get", { object: CLASS, id: ended.klass }, as(ada)))).code).toBe(
      "not_found",
    );
  });
});

describe("classToday answers each class by its weekly class's session (issue #909)", () => {
  it("a member gets the session of the class they booked that day, not the week's", async () => {
    expect(names(await today({}, as(ada)))).toEqual([["Press 1", [early.series]]]);
    expect(names(await today({}, as(ben)))).toEqual([["Pull 1", [late.series]]]);
    // By the class named: the same answer.
    expect(names(await today({ classId: early.klass }, as(ada)))).toEqual([
      ["Press 1", [early.series]],
    ]);
    expect(names(await today({ classId: late.klass }, as(ben)))).toEqual([
      ["Pull 1", [late.series]],
    ]);
    // A class they did not book, or no class that day, answers no session.
    expect((await today({ classId: late.klass }, as(ada))).sessions).toEqual([]);
    expect((await today({}, as(cal))).sessions).toEqual([]);
  });

  it("a coach and staff get each class's own session, and both by class type", async () => {
    for (const ctx of [staff(coach), staff(admin)]) {
      expect(names(await today({ classId: early.klass }, ctx))).toEqual([
        ["Press 1", [early.series]],
      ]);
      expect(names(await today({ classId: late.klass }, ctx))).toEqual([["Pull 1", [late.series]]]);
      expect(names(await today({ seriesId: late.series }, ctx))).toEqual([
        ["Pull 1", [late.series]],
      ]);
      expect(names(await today({}, ctx))).toEqual([
        ["Press 1", [early.series]],
        ["Pull 1", [late.series]],
      ]);
    }
  });

  it("a class of another class type is refused", async () => {
    const other = await create(admin, CLASSTYPE, { name: "Yoga", order: 2 });
    expect(
      (
        await refusal(
          run(
            "x.programs.classToday",
            { classTypeId: other, date: day, classId: early.klass },
            staff(admin),
          ),
        )
      ).inner,
    ).toBe("invalid_input");
  });
});
