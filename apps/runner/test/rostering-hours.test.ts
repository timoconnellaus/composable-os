// Stage 104 step 8: usual hours (ADR 1389) on the shipped Rostering pack, in the real host and
// sandbox with real Postgres. A person's usual hours are weekly duty series of the hours duty, so
// what is shown here is the host's part: the series make the person's shifts ahead; changing the
// hours from a date ends the old ones the day before and leaves what did not change; an
// exception is one day's shift and is taken back; a weekday marked not worked refuses hours once;
// nobody is on two shifts at once; and an assistant's change waits for a person.
import {
  type ActingUser,
  type ExtensionHost,
  type InvocationContext,
  newId,
  refreshSchemaRegistry,
} from "@composable-os/core";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { addDays, localOf, weekdayOf } from "../../../packs/rostering/hours.ts";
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
const SERIES = "rostering.dutyseries";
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
/** The person's scheduled shifts, as local dates and start times, in order. */
async function shiftsOf(account: string) {
  const found: Rec[] = [];
  let cursor: string | null | undefined;
  do {
    const page = await run<{ items: Rec[]; nextCursor?: string | null }>(
      "record.list",
      {
        object: SHIFT,
        filter: {
          and: [
            { field: "staff", op: "eq", value: account },
            { field: "state", op: "eq", value: "scheduled" },
          ],
        },
        limit: 100,
        ...(cursor ? { cursor } : {}),
      },
      staff(),
    );
    found.push(...page.items);
    cursor = page.nextCursor;
  } while (cursor);
  return found
    .map((shift) => ({ id: shift.id, ...localOf(String(shift.values.startsAt), zone) }))
    .sort((a, b) => a.date.localeCompare(b.date));
}
/** A local date and time in the zone as an instant (the zone has no half-hour surprises here). */
function instant(date: string, time: string): string {
  const guess = Date.parse(`${date}T${time}:00Z`);
  for (let hours = -14; hours <= 14; hours++) {
    const at = new Date(guess - hours * 3_600_000).toISOString();
    const local = localOf(at, zone);
    if (local.date === date && local.time === time) return at;
  }
  throw new Error(`no such local time: ${date} ${time}`);
}

/**
 * Runs the host's job that makes a series' shifts, as its queue does moments after a change (25
 * shifts a run), for every hours series of the person.
 */
async function made(account: string) {
  const series = await run<{ items: Rec[] }>(
    "record.list",
    { object: SERIES, filter: { field: "staff", op: "eq", value: account }, limit: 100 },
    staff(),
  );
  for (const one of series.items) {
    for (let i = 0; i < 3; i++) {
      await run(
        "recurring.generate",
        { object: SERIES, id: one.id },
        staff({ actor: "automation" }),
      ).catch(() => undefined);
    }
  }
}
/** Sets a person's usual hours and lets the host make their shifts. */
async function setHours(input: { account: string } & Record<string, unknown>) {
  await tool("setUsualHours", input);
  await made(input.account);
}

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
      shifts: { id: string; asUsual: boolean; paidMinutes: number }[];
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
  it("make the person's shifts ahead, and the week reads each day as usual", async () => {
    const liam = await person("Liam Apprentice");
    await setHours({ account: liam, lines: [WEEKDAYS] });
    const shifts = await shiftsOf(liam);
    expect(shifts.length).toBeGreaterThan(20);
    expect(
      shifts.every((s) => s.time === "07:00" && !["sat", "sun"].includes(weekdayOf(s.date))),
    ).toBe(true);
    const week = await weekOf(liam, monday);
    expect(week).toMatchObject({ usualMinutes: 2400, weekMinutes: 2400 });
    expect(week?.days.map((d) => d.shifts.map((s) => s.asUsual))).toEqual([
      [true],
      [true],
      [true],
      [true],
      [true],
      [],
      [],
    ]);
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
    const shifts = await shiftsOf(pat);
    const fridays = shifts.filter((s) => weekdayOf(s.date) === "fri");
    expect(fridays.length).toBeGreaterThan(0);
    expect(fridays.every((s) => s.date < from)).toBe(true);
    expect(shifts.some((s) => s.date >= from && weekdayOf(s.date) === "thu")).toBe(true);
    expect((await weekOf(pat, from))?.weekMinutes).toBe(4 * 480);
    expect((await weekOf(pat, monday))?.weekMinutes).toBe(5 * 480);
  });

  it("an exception is that day only, is taken back, and never puts someone on two shifts at once", async () => {
    const dale = await person("Dale Tradie");
    await setHours({ account: dale, lines: [WEEKDAYS] });
    const saturday = addDays(monday, 5);
    const made = await tool<{ shiftId: string; was: unknown }>("addException", {
      account: dale,
      date: saturday,
      startsAt: instant(saturday, "07:30"),
      endsAt: instant(saturday, "11:30"),
    });
    expect(made.was).toBeNull();
    let week = await weekOf(dale, monday);
    expect(week?.weekMinutes).toBe(2400 + 240);
    expect(week?.days[5]?.shifts).toMatchObject([{ asUsual: false, paidMinutes: 240 }]);

    // An early finish on the Monday changes that day's shift; the next Monday is as usual.
    const early = await tool<{ shiftId: string; was: { endsAt: string } | null }>("addException", {
      account: dale,
      date: monday,
      startsAt: instant(monday, "07:00"),
      endsAt: instant(monday, "12:00"),
    });
    expect(early.was?.endsAt).toBe(instant(monday, "15:30"));
    week = await weekOf(dale, monday);
    expect(week?.days[0]?.shifts).toMatchObject([{ asUsual: false, paidMinutes: 300 }]);
    expect((await weekOf(dale, addDays(monday, 7)))?.days[0]?.shifts).toMatchObject([
      { asUsual: true },
    ]);

    await tool("undoException", early);
    await tool("undoException", made);
    week = await weekOf(dale, monday);
    expect(week?.weekMinutes).toBe(2400);
    expect(week?.days[5]?.shifts).toEqual([]);

    // Hours of a second line that overlap the first are the pack's refusal; a second shift at
    // the same time made behind the tools is the host's.
    expect(
      await rule(
        run(
          "record.create",
          {
            object: SHIFT,
            values: {
              duty: (
                await run<{ items: Rec[] }>(
                  "record.list",
                  { object: "rostering.duty", limit: 1 },
                  staff(),
                )
              ).items[0]?.id,
              startsAt: instant(monday, "08:00"),
              endsAt: instant(monday, "09:00"),
              timezone: zone,
              staff: dale,
            },
          },
          staff(),
        ),
      ),
    ).toBe("double_booked");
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
      shifts: [{ asUsual: false, paidMinutes: 480 }],
    });
    expect(week?.weekMinutes).toBe(5 * 480);
  });

  it("an assistant's change waits for a person", async () => {
    const jo = await person("Jo Office");
    const before = (
      await run<{ items: Rec[] }>("record.list", { object: SERIES, limit: 100 }, staff())
    ).items.length;
    const e = await refusal(
      tool(
        "setUsualHours",
        { account: jo, lines: [WEEKDAYS] },
        staff({ actor: "assistant", origin: { surface: "assistant", sessionId: unique("s") } }),
      ),
    );
    expect(e.code).toBe("pending_approval");
    expect(
      (await run<{ items: Rec[] }>("record.list", { object: SERIES, limit: 100 }, staff())).items,
    ).toHaveLength(before);
  });
});
