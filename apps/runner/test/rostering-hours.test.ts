// Stage 104 step 8: usual hours (ADR 1389) on the shipped Rostering pack, in the real host and
// sandbox with real Postgres. A person's usual hours are their weekly hours in the host, so what
// is shown here is the host's part: the hours are kept in core_staff_hours and no shift is made;
// changing them from a date ends the old ones the day before and leaves what did not change; an
// exception is that day's own hours and is taken back; a weekday marked not worked refuses hours
// once; someone is put on a shift inside their hours, and still never on two shifts at once; and
// an assistant's change waits for a person.
import {
  type ActingUser,
  type ExtensionHost,
  type InvocationContext,
  newId,
  refreshSchemaRegistry,
} from "@composable-os/core";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { addDays, instantAt, weekdayOf } from "../../../packs/rostering/hours.ts";
import { setPreset } from "./automation-fixture.ts";
import { rawSql } from "./database.ts";
import { createAdmin, db, host, refusal, run, unique } from "./helpers.ts";
import { packFiles } from "./pack-files.ts";

const files = packFiles("rostering");
const shippedHost: ExtensionHost = {
  ...host,
  shipped: async () => [
    ...(await host.shipped()).filter((s) => s.id !== "rostering"),
    { id: "rostering", version: "0.1.0" },
  ],
  commitShipped: (id) =>
    id === "rostering"
      ? host.commit({
          id,
          files,
          message: "Shipped rostering 0.1.0",
          author: { name: "Composable OS", email: "release@composableos.dev" },
        })
      : host.commitShipped(id),
};

const SHIFT = "rostering.shift";
let admin: ActingUser;
let zone: string;
/** The Monday after next, so no day of the weeks used has passed. */
let monday: string;

const staff = (extra: Partial<InvocationContext> = {}): InvocationContext => ({
  actor: "human",
  user: admin,
  origin: { surface: "ui" },
  db,
  extensionHost: shippedHost,
  ...extra,
});
const tool = <T = Record<string, unknown>>(name: string, input: unknown, ctx = staff()) =>
  run<T>(`x.rostering.${name}`, input, ctx);
const rule = async (promise: Promise<unknown>) => {
  const e = await refusal(promise);
  const details = (e.details ?? {}) as Record<string, unknown>;
  const inner = (details.details ?? {}) as Record<string, unknown>;
  return String(details.rule ?? inner.rule ?? details.code ?? e.code);
};

async function person(name: string): Promise<string> {
  const id = newId("user");
  const now = new Date().toISOString();
  await rawSql.run(
    "INSERT INTO core_user (id, name, email, email_verified, created_at, updated_at, role) VALUES (?, ?, ?, TRUE, ?, ?, ?)",
    id,
    name,
    `${unique("staff")}@example.com`,
    now,
    now,
    "member",
  );
  return id;
}

type Rec = { id: string; values: Record<string, unknown> };
/** The host's hours entries of a person, oldest first. */
const entriesOf = (account: string) =>
  rawSql.all(
    "SELECT kind, weekdays, from_date, until_date, break_minutes FROM core_staff_hours WHERE account_id = ? ORDER BY set_at, id",
    account,
  ) as Promise<
    {
      kind: string;
      weekdays: string | null;
      from_date: string | null;
      until_date: string | null;
      break_minutes: number;
    }[]
  >;
/** The person's shifts of any kind. */
const shiftsOf = async (account: string) =>
  (
    await run<{ items: Rec[] }>(
      "record.list",
      { object: SHIFT, filter: { field: "staff", op: "eq", value: account }, limit: 100 },
      staff(),
    )
  ).items;
const instant = (date: string, time: string) => instantAt(date, time, zone);
const setHours = (input: { account: string } & Record<string, unknown>) =>
  tool("setUsualHours", input);

const WEEKDAYS = {
  days: ["mon", "tue", "wed", "thu", "fri"],
  starts: "07:00",
  length: 510,
  breakMinutes: 30,
};

interface Week {
  people: {
    account: string;
    weekMinutes: number;
    usualMinutes: number;
    days: {
      date: string;
      off: string | null;
      hours: { asUsual: boolean; paidMinutes: number }[];
    }[];
  }[];
}
const weekOf = async (account: string, from: string) =>
  (await tool<Week>("hoursWeek", { from })).people.find((p) => p.account === account);

beforeAll(async () => {
  admin = await createAdmin();
  await run("extension.install", { id: "rostering", shipped: true }, staff());
  await refreshSchemaRegistry(db.query);
  const me = await tool<{ zone: string; today: string }>("me", {});
  zone = me.zone;
  let day = addDays(me.today, 7);
  while (weekdayOf(day) !== "mon") day = addDays(day, 1);
  monday = day;
}, 180_000);

afterAll(() => setPreset("balanced"));

describe("usual hours in the real host", () => {
  it("are kept as the person's hours, make no shift, and the week reads each day as usual", async () => {
    const liam = await person("Liam Apprentice");
    await setHours({ account: liam, lines: [WEEKDAYS] });
    expect(await entriesOf(liam)).toMatchObject([
      { kind: "weekly", weekdays: "mon,tue,wed,thu,fri", until_date: null },
    ]);
    expect(Number((await entriesOf(liam))[0]?.break_minutes)).toBe(30);
    expect(await shiftsOf(liam)).toEqual([]);
    const week = await weekOf(liam, monday);
    expect(week).toMatchObject({ usualMinutes: 2400, weekMinutes: 2400 });
    expect(week?.days.map((d) => d.hours.map((s) => s.asUsual))).toEqual([
      [true],
      [true],
      [true],
      [true],
      [true],
      [],
      [],
    ]);
    const usual = await tool<{ lines: { starts: string; length: number }[] }>("usualHours", {
      account: liam,
    });
    expect(usual.lines).toMatchObject([{ starts: "07:00", length: 510, breakMinutes: 30 }]);
  });

  it("change from a date: later Fridays go, earlier ones and the other days stay", async () => {
    const pat = await person("Pat Storeperson");
    await setHours({ account: pat, lines: [WEEKDAYS] });
    const from = addDays(monday, 7);
    await setHours({
      account: pat,
      lines: [{ ...WEEKDAYS, days: ["mon", "tue", "wed", "thu"] }],
      from,
    });
    expect(
      (await entriesOf(pat))
        .map((e) => [e.weekdays, String(e.until_date ?? "").slice(0, 10)])
        // The new hours are written before the old ones are ended: the order is not the point.
        .sort((x, y) => String(y[0]).length - String(x[0]).length),
    ).toEqual([
      ["mon,tue,wed,thu,fri", addDays(from, -1)],
      ["mon,tue,wed,thu", ""],
    ]);
    expect((await weekOf(pat, from))?.weekMinutes).toBe(4 * 480);
    expect((await weekOf(pat, monday))?.weekMinutes).toBe(5 * 480);
    // The same hours again change nothing.
    await setHours({
      account: pat,
      lines: [{ ...WEEKDAYS, days: ["mon", "tue", "wed", "thu"] }],
      from: addDays(from, 7),
    });
    expect(await entriesOf(pat)).toHaveLength(2);
  });

  it("an exception is that day only and is taken back", async () => {
    const dale = await person("Dale Tradie");
    await setHours({ account: dale, lines: [WEEKDAYS] });
    const saturday = addDays(monday, 5);
    const made = await tool<{ was: unknown }>("addException", {
      account: dale,
      date: saturday,
      startsAt: instant(saturday, "07:30"),
      endsAt: instant(saturday, "11:30"),
    });
    expect(made.was).toBeNull();
    let week = await weekOf(dale, monday);
    expect(week?.weekMinutes).toBe(2400 + 240);
    expect(week?.days[5]?.hours).toMatchObject([{ asUsual: false, paidMinutes: 240 }]);

    // An early finish on the Monday is that day's own hours; the next Monday is as usual.
    const early = await tool<{ was: unknown }>("addException", {
      account: dale,
      date: monday,
      startsAt: instant(monday, "07:00"),
      endsAt: instant(monday, "12:00"),
    });
    expect(early.was).toBeNull();
    week = await weekOf(dale, monday);
    expect(week?.days[0]?.hours).toMatchObject([
      { asUsual: false, paidMinutes: 300, startsAt: instant(monday, "07:00") },
    ]);
    expect((await weekOf(dale, addDays(monday, 7)))?.days[0]?.hours).toMatchObject([
      { asUsual: true },
    ]);
    // Changed again, the day still has one entry, and undo puts the first change back.
    const later = await tool<{ was: { endsAt: string } | null }>("addException", {
      account: dale,
      date: monday,
      startsAt: instant(monday, "07:00"),
      endsAt: instant(monday, "13:00"),
    });
    expect(later.was?.endsAt).toBe(instant(monday, "12:00"));
    expect((await entriesOf(dale)).filter((e) => e.kind === "day")).toHaveLength(2);
    await tool("undoException", later);
    expect((await weekOf(dale, monday))?.days[0]?.hours).toMatchObject([{ paidMinutes: 300 }]);

    await tool("undoException", early);
    await tool("undoException", made);
    week = await weekOf(dale, monday);
    expect(week?.weekMinutes).toBe(2400);
    expect(week?.days[5]?.hours).toEqual([]);
    expect(await rule(tool("undoException", made))).toBe("not_hours");
  });

  it("hours leave a person free to be put on a shift inside them, and never on two at once", async () => {
    const kim = await person("Kim Tradie");
    await setHours({ account: kim, lines: [WEEKDAYS] });
    const duty = (
      await run<Rec>(
        "record.create",
        { object: "rostering.duty", values: { name: unique("Depot") } },
        staff(),
      )
    ).id;
    const shift = (from: string, to: string) =>
      run<Rec>(
        "record.create",
        {
          object: SHIFT,
          values: {
            duty,
            startsAt: instant(monday, from),
            endsAt: instant(monday, to),
            timezone: zone,
            staff: kim,
          },
        },
        staff(),
      );
    // Inside the 7 am to 3:30 pm they work: booked.
    await shift("08:00", "10:00");
    expect(await shiftsOf(kim)).toHaveLength(1);
    // A second at the same time is still the host's refusal.
    expect(await rule(shift("09:00", "11:00"))).toBe("double_booked");
  });

  it("a weekday marked not worked refuses hours once, and goes ahead when told to", async () => {
    const liam = await person("Liam Second");
    await setHours({
      account: liam,
      lines: [{ ...WEEKDAYS, days: ["mon", "tue", "wed", "fri"] }],
      daysOff: [{ weekday: "thu", reason: "tafe" }],
    });
    const thursday = addDays(monday, 3);
    const hours = {
      account: liam,
      date: thursday,
      startsAt: instant(thursday, "07:00"),
      endsAt: instant(thursday, "15:30"),
      breakMinutes: 30,
    };
    expect(await rule(tool("addException", hours))).toBe("usually_off");
    await tool("addException", { ...hours, anyway: true });
    const week = await weekOf(liam, monday);
    expect(week?.days[3]).toMatchObject({
      off: "tafe",
      hours: [{ asUsual: false, paidMinutes: 480 }],
    });
    expect(week?.weekMinutes).toBe(5 * 480);
  });

  it("an assistant's change waits for a person", async () => {
    const jo = await person("Jo Office");
    const e = await refusal(
      tool(
        "setUsualHours",
        { account: jo, lines: [WEEKDAYS] },
        staff({ actor: "assistant", origin: { surface: "assistant", sessionId: unique("s") } }),
      ),
    );
    expect(e.code).toBe("pending_approval");
    expect(await entriesOf(jo)).toEqual([]);
  });
});
