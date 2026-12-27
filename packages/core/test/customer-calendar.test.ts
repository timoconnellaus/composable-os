// Stage 142 (ADR 2020): `me.calendar`, everything booked for a customer and the children they act
// for, against the real host. A fixture pack declares `calendarEntry` with `zone`, `who` and
// `says`. Tested here: the order, whose each is, the words, what is cancelled and when it shows,
// the local day an entry is on (a night the clocks change, an event over midnight), the range's
// limits, that the private feed still shows its live states alone, and what the check refuses.
// Nobody else's entries: the isolation suite (isolation-suite.ts). All names are fixture names.
import type { ExtensionManifest } from "@composable-os/sdk";
import { formatClockRange } from "@composable-os/sdk/display";
import { beforeAll, describe, expect, it } from "vitest";
import { type ActingUser, checkManifest, customerFeedEvents } from "../src/index.ts";
import { rawSql } from "./database.ts";
import { extId, manifest, reconcile } from "./extension-helpers.ts";
import { context, createUser, db } from "./helpers.ts";
import { type Buyer, createBuyer, outside, refusal, run } from "./order-fixtures.ts";

const ext = extId("mecal");
const BOOKING = `${ext}.booking`;
const DAY = 86_400_000;
const NOW = Date.now();
const STATES = ["booked", "waiting", "pending", "attended", "no_show", "cancelled", "off", "left"];

function fixture(id: string, entry: Record<string, unknown> = {}): ExtensionManifest {
  return manifest(id, {
    objects: {
      coach: {
        label: "Coach",
        plural: "Coaches",
        titleField: "name",
        fields: {
          name: { type: "text", label: "Name", required: true },
          phone: { type: "text", label: "Phone" },
        },
        public: { read: ["name"] },
      },
      booking: {
        label: "Booking",
        plural: "Bookings",
        titleField: "title",
        fields: {
          title: { type: "text", label: "Title" },
          person: { type: "relation", label: "Person", to: "person" },
          coach: { type: "relation", label: "Coach", to: `${id}.coach` },
          startsAt: { type: "datetime", label: "Starts at" },
          endsAt: { type: "datetime", label: "Ends at" },
          zone: { type: "timezone", label: "Zone" },
          note: { type: "longText", label: "Staff note" },
          state: {
            type: "select",
            label: "State",
            options: STATES.map((value) => ({ value, label: value })),
          },
        },
        states: {
          field: "state",
          initial: "booked",
          moves: STATES.slice(1).map((to) => ({ from: "booked", to, by: ["staff"] })),
        },
        customer: {
          field: "person",
          read: ["person", "title", "coach", "startsAt", "endsAt", "zone", "state"],
          write: [],
          guardians: {},
        },
        calendarEntry: {
          starts: "startsAt",
          ends: "endsAt",
          title: "title",
          live: ["booked", "attended"],
          zone: "zone",
          who: "coach.name",
          says: {
            waiting: "waiting",
            pending: "to_pay",
            attended: "came",
            no_show: "missed",
            cancelled: "cancelled",
            off: "called_off",
          },
          ...entry,
        },
      },
    },
  });
}

interface Entry {
  kind: string;
  label: string;
  id: string;
  title: string;
  startsAt: string;
  endsAt: string;
  timeZone: string;
  who: string | null;
  person: { id: string; self: boolean; name: string | null };
  state: string;
  section: string | null;
}
interface Answer {
  entries: Entry[];
  more: boolean;
  children: { id: string; name: string }[];
  timeZone: string;
}

let admin: ActingUser;
let coach: string;
const day = (days: number) => new Date(NOW + days * DAY).toISOString().slice(0, 10);
const at = (days: number, hour = 9) => `${day(days)}T${String(hour).padStart(2, "0")}:00:00.000Z`;

async function book(
  person: string,
  title: string,
  startsAt: string,
  extra: Record<string, unknown> = {},
  state?: string,
): Promise<string> {
  const { id } = await run<{ id: string }>(
    "record.create",
    {
      object: BOOKING,
      values: {
        title,
        person,
        startsAt,
        endsAt: new Date(Date.parse(startsAt) + 3_600_000).toISOString(),
        note: "Staff only",
        ...extra,
      },
    },
    context(admin),
  );
  if (state) {
    await run("record.update", { object: BOOKING, id, values: { state } }, context(admin));
  }
  return id;
}
const calendar = (who: Buyer, from = day(-10), until = day(10)) =>
  run<Answer>("me.calendar", { from, until }, outside(who.principal));

beforeAll(async () => {
  admin = await createUser("admin");
  await reconcile(fixture(ext));
  await rawSql.run(
    "INSERT INTO core_extensions (id, source, status, version, commit_oid, manifest, user_id, installed_at, updated_at) VALUES (?, 'shipped', 'active', '1.0.0', 'c1', ?, ?, ?, ?)",
    ext,
    JSON.stringify({
      id: ext,
      version: "1.0.0",
      tools: {},
      portal: {
        late: { label: "Later", order: 20, has: [BOOKING] },
        mine: { label: "Mine", order: 9, has: [BOOKING] },
      },
    }),
    admin.id,
    at(0),
    at(0),
  );
  coach = (
    await run<{ id: string }>(
      "record.create",
      { object: `${ext}.coach`, values: { name: "Tess Walker", phone: "0400" } },
      context(admin),
    )
  ).id;
});

describe("what is in it", () => {
  it("a parent's and a child's in one list, in time order, with the right name on each", async () => {
    const parent = await createBuyer(admin, "mecalp");
    const child = await run<{ id: string }>("person.create", { givenName: "Leo" }, context(admin));
    const link = await run<{ id: string }>(
      "person.link.add",
      { guardianId: parent.principal.personId, dependantId: child.id },
      context(admin),
    );
    const second = await book(child.id, "Junior swim", at(3, 7), { zone: "Australia/Sydney" });
    const first = await book(parent.principal.personId, "Strength", at(2), { coach });
    const answer = await calendar(parent);
    expect(answer.entries.map((e) => e.id)).toEqual([first, second]);
    expect(answer.entries[0]).toEqual({
      kind: BOOKING,
      label: "Booking",
      id: first,
      title: "Strength",
      startsAt: at(2),
      endsAt: at(2, 10),
      timeZone: answer.timeZone,
      place: null,
      who: "Tess Walker",
      person: { id: parent.principal.personId, self: true, name: null },
      // Its object says nothing of an adult who comes too (stage 167).
      with: null,
      state: "booked",
      // Where its pack shows it: the first of the sections that hold one.
      section: `${ext}.mine`,
    });
    expect(answer.entries[1]).toMatchObject({
      timeZone: "Australia/Sydney",
      person: { id: child.id, self: false, name: "Leo" },
    });
    expect(answer.children).toEqual([{ id: child.id, name: "Leo" }]);
    expect(answer.more).toBe(false);
    for (const hidden of ["Staff only", "0400"]) {
      expect(JSON.stringify(answer)).not.toContain(hidden);
    }
    // Ending the link takes the child's away at once.
    await run("person.link.end", { id: link.id }, context(admin));
    const after = await calendar(parent);
    expect(after.entries.map((e) => e.id)).toEqual([first]);
    expect(after.children).toEqual([]);
  });

  it("says how each stands: more than the feed, which keeps to its live states", async () => {
    const who = await createBuyer(admin, "mecals");
    const me = who.principal.personId;
    for (const [title, days, state] of [
      ["came", -4, "attended"],
      ["missed", -3, "no_show"],
      ["cancelled before", -2, "cancelled"],
      ["moved away", -1, "left"],
      ["booked", 1, undefined],
      ["waiting", 2, "waiting"],
      ["to pay", 3, "pending"],
      ["cancelled, to come", 4, "cancelled"],
      ["called off", 5, "off"],
    ] as const) {
      await book(me, title, at(days), {}, state);
    }
    const { entries } = await calendar(who);
    expect(entries.map((e) => [e.title, e.state])).toEqual([
      ["came", "came"],
      ["missed", "missed"],
      ["cancelled before", "cancelled"],
      ["booked", "booked"],
      ["waiting", "waiting"],
      ["to pay", "to_pay"],
      // Their own cancelled booking is not among what is coming; one called off is.
      ["called off", "called_off"],
    ]);
    const feed = await customerFeedEvents(
      { db: db.query, principal: who.principal },
      new Date(NOW),
    );
    expect(feed.map((e) => e.title)).toEqual(["came", "booked"]);
  });
});

describe("the day it is on is its own zone's", () => {
  it("a booking on the night the clocks change is on its local day, at its local time", async () => {
    const who = await createBuyer(admin, "mecald");
    const me = who.principal.personId;
    const zone = "Australia/Sydney";
    // Daylight time ends in Sydney at 3:00 am on Sunday 4 April 2027 (16:00 UTC the day before).
    const before = await book(me, "Late", "2027-04-03T12:30:00.000Z", { zone }); // Sat 11:30 pm
    const after = await book(me, "Early", "2027-04-03T20:00:00.000Z", { zone }); // Sun 6:00 am
    const saturday = await calendar(who, "2027-04-03", "2027-04-03");
    const sunday = await calendar(who, "2027-04-04", "2027-04-04");
    // The late one runs past midnight: it is on both days.
    expect(saturday.entries.map((e) => e.id)).toEqual([before]);
    expect(sunday.entries.map((e) => e.id)).toEqual([before, after]);
    const early = sunday.entries[1] as Entry;
    expect(formatClockRange(early.startsAt, early.endsAt, early.timeZone)).toBe("6:00 am–7:00 am");
  });

  it("one that ends at midnight is not on the day that begins then", async () => {
    const who = await createBuyer(admin, "mecalm");
    const id = await book(who.principal.personId, "Late", "2027-06-01T23:00:00.000Z", {
      zone: "UTC",
    });
    expect((await calendar(who, "2027-06-01", "2027-06-01")).entries.map((e) => e.id)).toEqual([
      id,
    ]);
    expect((await calendar(who, "2027-06-02", "2027-06-02")).entries).toEqual([]);
  });
});

describe("what it refuses", () => {
  it("more than 62 days, a range backwards, and a day that is not one", async () => {
    const who = await createBuyer(admin, "mecalr");
    await calendar(who, "2027-01-01", "2027-03-03");
    for (const [from, until] of [
      ["2027-01-01", "2027-03-04"],
      ["2027-01-02", "2027-01-01"],
      ["2027-02-30", "2027-03-01"],
    ]) {
      const refused = await refusal(run("me.calendar", { from, until }, outside(who.principal)));
      expect(refused.code).toBe("invalid_input");
    }
    await expect(
      run("me.calendar", { from: day(0), until: day(1) }, context(admin)),
    ).rejects.toThrow();
  });

  it("a declaration naming a state that is not one, or a private field of who runs it", async () => {
    const id = extId("mecalbad");
    const states = await checkManifest(
      db.query,
      id,
      fixture(id, { says: { nowhere: "booked" } }),
      at(0),
    );
    expect(states.issues).toEqual([
      expect.objectContaining({
        path: "objects.booking.calendarEntry.says",
        message: expect.stringContaining("not a state"),
      }),
    ]);
    const who = await checkManifest(db.query, id, fixture(id, { who: "coach.phone" }), at(0));
    expect(who.issues).toEqual([
      expect.objectContaining({ path: "objects.booking.calendarEntry.who" }),
    ]);
  });
});
