// Stage 153 (ADRs 2130 and 2131), on a fixture class type, class, plan, membership and booking:
// when a customer may book (a clock time of the day, half days, and the number the plan they hold
// gives) and how much one Person may hold (at once, in a day, at the same time, in a row). The
// limits are the database's: two bookings at once never go past one. Every clock is injected.
import { validateManifest } from "@composable-os/sdk";
import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import { z } from "zod";
import {
  type ActingUser,
  coreRegistry,
  createInvoker,
  createRecord,
  createRegistry,
  defineOperation,
  invoke,
  invokeByName,
  requireExtensionObject,
  updateRecordAsHost,
} from "../src/index.ts";
import { createCustomer, installShop } from "./customer-fixtures.ts";
import { rawSql } from "./database.ts";
import { extId, manifest, reconcile } from "./extension-helpers.ts";
import { context, createUser, db, refusal as refused, unique } from "./helpers.ts";

const ext = extId("brl");
const KIND = `${ext}.kind`;
const KLASS = `${ext}.klass`;
const BOOKING = `${ext}.booking`;
const PLAN = `${ext}.plan`;
const MEMBERSHIP = `${ext}.membership`;
const ZONE = "Australia/Sydney";

const number = (label: string) => ({ type: "number", label }) as const;
const window = {
  from: {
    at: "klass.startsAt",
    daysBefore: {
      field: "klass.kind.opensDays",
      setting: "opensDays",
      held: "opensDays",
      unheld: "casualDays",
    },
    atMinute: { field: "klass.kind.opensMinute", setting: "opensMinute" },
    zone: "klass.tz",
  },
  until: {
    at: "klass.startsAt",
    minutesBefore: {
      field: "klass.kind.closesMinutes",
      setting: "closesMinutes",
      held: "closesMinutes",
      unheld: "casualCloses",
    },
  },
};

const fixture = (id: string) =>
  manifest(id, {
    settings: {
      opensDays: { type: "number", label: "Opens", default: 7 },
      opensMinute: { type: "number", label: "At" },
      closesMinutes: { type: "number", label: "Closes", default: 0 },
      casualDays: { type: "number", label: "Opens, per class" },
      casualCloses: { type: "number", label: "Closes, per class" },
      atOnce: { type: "number", label: "At once" },
      inDay: { type: "number", label: "In a day" },
      inRow: { type: "number", label: "In a row" },
      overlap: { type: "boolean", label: "Two at the same time", default: true },
      late: { type: "number", label: "Free to change until, minutes before", default: 60 },
      changes: { type: "boolean", label: "Members can change to another time", default: true },
    },
    objects: {
      kind: {
        label: "Kind",
        plural: "Kinds",
        titleField: "name",
        fields: {
          name: { type: "text", label: "Name", required: true },
          opensDays: number("Opens"),
          opensMinute: number("At"),
          closesMinutes: number("Closes"),
        },
      },
      klass: {
        label: "Class",
        plural: "Classes",
        titleField: "name",
        fields: {
          name: { type: "text", label: "Name", required: true },
          kind: { type: "relation", label: "Kind", to: `${id}.kind` },
          startsAt: { type: "datetime", label: "Starts at" },
          endsAt: { type: "datetime", label: "Ends at" },
          tz: { type: "timezone", label: "Zone" },
          places: number("Places"),
        },
        capacity: { places: "places" },
        public: { read: ["name", "startsAt"] },
      },
      plan: {
        label: "Plan",
        plural: "Plans",
        titleField: "name",
        fields: {
          name: { type: "text", label: "Name", required: true },
          opensDays: number("Opens"),
          closesMinutes: number("Closes"),
        },
      },
      membership: {
        label: "Membership",
        plural: "Memberships",
        titleField: "name",
        fields: {
          name: { type: "text", label: "Name" },
          person: { type: "relation", label: "Person", to: "person", required: true },
          plan: { type: "relation", label: "Plan", to: `${id}.plan` },
          uses: number("Uses"),
          kinds: { type: "relation", label: "Kinds", to: `${id}.kind`, many: true },
        },
        allowance: {
          holds: {
            person: "person",
            uses: "uses",
            per: "week",
            emptyIsUnlimited: true,
            spendsOn: { object: "booking", when: [{ field: "kindId", in: "kinds" }] },
            windows: { opensDays: "plan.opensDays", closesMinutes: "plan.closesMinutes" },
          },
        },
      },
      booking: {
        label: "Booking",
        plural: "Bookings",
        titleField: "name",
        fields: {
          name: { type: "text", label: "Name" },
          klass: { type: "relation", label: "Class", to: `${id}.klass` },
          person: { type: "relation", label: "Person", to: "person" },
          holder: { type: "text", label: "Paid from" },
          kindId: { type: "relation", label: "Kind", to: `${id}.kind`, readOnly: true },
          movedFrom: { type: "relation", label: "Moved from", to: `${id}.booking` },
          paidOtherwise: { type: "boolean", label: "Paid at the desk", readOnly: true },
          state: {
            type: "select",
            label: "State",
            options: ["booked", "waiting", "cancelled", "moved"].map((value) => ({
              value,
              label: value,
            })),
          },
        },
        customer: { field: "person", read: ["klass", "state"], write: [] },
        states: {
          field: "state",
          initial: "booked",
          create: { in: { waiting: ["staff", "customer"] }, window },
          moves: [
            { from: "waiting", to: "booked", by: ["host"] },
            {
              from: ["booked", "waiting"],
              to: "cancelled",
              by: ["staff", "customer"],
              final: true,
            },
            {
              from: "booked",
              to: "moved",
              by: ["staff", "customer"],
              final: true,
              customerWindow: {
                until: { at: "klass.startsAt", minutesBefore: { setting: "late" } },
              },
              customerIf: "changes",
            },
          ],
        },
        claims: {
          on: "klass",
          confirmed: ["booked"],
          waitlist: { state: "waiting", promote: "booked", until: "klass.startsAt" },
        },
        unique: [{ fields: ["person", "klass"], states: ["booked", "waiting"] }],
        limits: {
          person: "person",
          states: ["booked", "waiting"],
          starts: "klass.startsAt",
          ends: "klass.endsAt",
          zone: "klass.tz",
          atOnce: "atOnce",
          inDay: "inDay",
          inRow: "inRow",
          overlap: "overlap",
        },
        allowance: {
          spends: {
            person: "person",
            holder: "holder",
            spendIn: ["booked"],
            returnIn: ["cancelled", "moved"],
            movedFrom: { field: "movedFrom", state: "moved" },
            at: "klass.startsAt",
            copy: { kindId: "klass.kind" },
            waived: "paidOtherwise",
          },
        },
      },
    },
  });

let admin: ActingUser;
const NOW = "2026-03-02T00:00:00.000Z";
const at = (now: string) => context(admin, { clock: () => new Date(now) });

const make = (by: "customer" | "host") =>
  defineOperation({
    name: `fixture.brl${by}`,
    description: "Test fixture: creates a booking as this mover's write is judged.",
    input: z.object({ values: z.record(z.string(), z.unknown()) }),
    output: z.object({ id: z.string() }),
    permission: "records:write",
    risk: "write",
    async handler(input, ctx) {
      return { id: await createRecord(ctx, requireExtensionObject(BOOKING), input.values, { by }) };
    },
  });
const hostUpdate = defineOperation({
  name: "fixture.brlupdate",
  description: "Test fixture: changes a booking as the host.",
  input: z.object({ id: z.string(), values: z.record(z.string(), z.unknown()) }),
  output: z.object({ ok: z.boolean() }),
  permission: "records:write",
  risk: "write",
  async handler(input, ctx) {
    await updateRecordAsHost(ctx, BOOKING, input.id, input.values);
    return { ok: true };
  },
});
const fixtures = createInvoker(
  createRegistry([...coreRegistry.list(), make("customer"), make("host"), hostUpdate]),
);

const create = async (object: string, values: Record<string, unknown>, now = NOW) =>
  ((await invoke("record.create", { object, values }, at(now))) as { id: string }).id;

async function person(): Promise<string> {
  const tag = unique("m");
  const made = await invoke(
    "person.create",
    { givenName: tag, emails: [{ email: `${tag}@rules.example` }] },
    context(admin),
  );
  return made.id as string;
}

async function klass(
  startsAt: string,
  options: {
    minutes?: number;
    kind?: Record<string, unknown>;
    places?: number;
    name?: string;
  } = {},
) {
  const kind = await create(KIND, { name: unique("Kind"), ...options.kind });
  return create(KLASS, {
    name: options.name ?? unique("Class"),
    kind,
    startsAt,
    endsAt: new Date(Date.parse(startsAt) + (options.minutes ?? 60) * 60_000).toISOString(),
    tz: ZONE,
    places: options.places ?? 10,
  });
}

async function plan(who: string, values: Record<string, unknown> = {}, uses: number | null = null) {
  const id = await create(PLAN, { name: unique("Plan"), ...values });
  return create(MEMBERSHIP, { name: unique("M"), person: who, plan: id, uses });
}

async function setting(value: Record<string, unknown>) {
  await rawSql.run(
    "INSERT INTO core_extension_settings (extension_id, value, updated_at, updated_by) VALUES (?, ?, ?, ?) ON CONFLICT (extension_id) DO UPDATE SET value = excluded.value",
    ext,
    JSON.stringify(value),
    NOW,
    admin.id,
  );
}

const book = async (values: Record<string, unknown>, now = NOW) =>
  ((await fixtures.invoke("fixture.brlcustomer", { values }, at(now))) as { id: string }).id;
/** Books as a customer on a plan with no limit and no window of its own. */
const usual = new Map<string, Promise<string>>();
const casual = async (klassId: string, who: string, now = NOW, more = {}) => {
  const held = usual.get(who) ?? plan(who);
  usual.set(who, held);
  await held;
  return book({ klass: klassId, person: who, ...more }, now);
};

const entry = async (klassId: string, who?: string, now = NOW) => {
  const out = (await invoke(
    "capacity.entry",
    { object: KLASS, ids: [klassId], ...(who ? { person: who } : {}) },
    at(now),
  )) as {
    entries: { opensAt: string; closesAt: string; opens: unknown; limits: { rule: string }[] }[];
  };
  return out.entries[0] as (typeof out.entries)[number];
};
const activeOf = async (who: string) =>
  Number(
    (
      await rawSql.first<{ n: number }>(
        `SELECT count(*) AS n FROM x_${ext}_booking WHERE person = ? AND state IN ('booked','waiting')`,
        who,
      )
    )?.n ?? 0,
  );

beforeAll(async () => {
  admin = await createUser("admin");
  await reconcile(fixture(ext));
  await rawSql.run(
    "INSERT INTO core_extensions (id, source, status, version, commit_oid, manifest, user_id, installed_at, updated_at) VALUES (?, 'runtime', 'active', '1.0.0', 'c1', ?, ?, ?, ?)",
    ext,
    JSON.stringify(fixture(ext)),
    admin.id,
    NOW,
    NOW,
  );
}, 60_000);
beforeEach(() => setting({}));

describe("the declarations", () => {
  it("pass the contract, and their mistakes are named", () => {
    expect(validateManifest(fixture("okbrl")).issues).toEqual([]);
    const broken = JSON.parse(JSON.stringify(fixture("badbrl")));
    const booking = broken.objects.booking;
    booking.limits = {
      person: "klass",
      states: ["booked", "gone"],
      starts: "klass.name",
      ends: "klass.kind.opensDays",
      atOnce: "overlap",
      overlap: "atOnce",
      inDay: "nope",
    };
    booking.states.create.window.from.atMinute = {
      first: "klass.places",
      field: "klass.name",
      setting: "overlap",
    };
    booking.states.create.window.until.minutesBefore = {
      first: "klass.name",
      field: "klass.places",
      unheld: "atOnce",
    };
    broken.objects.membership.allowance.holds.windows = { opensDays: "plan.name" };
    expect(validateManifest(broken).issues.map((i) => i.path)).toEqual(
      expect.arrayContaining([
        "objects.booking.limits.person",
        "objects.booking.limits.states",
        "objects.booking.limits.starts",
        "objects.booking.limits.ends",
        "objects.booking.limits.atOnce",
        "objects.booking.limits.overlap",
        "objects.booking.limits.inDay",
        "objects.booking.states.create.window.from.atMinute.first",
        "objects.booking.states.create.window.from.atMinute.field",
        "objects.booking.states.create.window.from.atMinute.setting",
        "objects.booking.states.create.window.until.minutesBefore.first",
        "objects.booking.states.create.window.until.minutesBefore.unheld",
        "objects.membership.allowance.holds.windows.opensDays",
      ]),
    );
  });
});

describe("when booking opens", () => {
  // Sydney's clocks go back on 5 April 2026, at 3:00 am. A class at 6:00 am on the 8th.
  const AFTER = "2026-04-07T20:00:00.000Z";
  it("at a clock time, on both sides of a clock change", async () => {
    await setting({ opensMinute: 480 });
    // Summer time still on the 1st: 8:00 am is 21:00 UTC the day before.
    expect((await entry(await klass(AFTER))).opensAt).toBe("2026-03-31T21:00:00.000Z");
    // A week later both days are standard time: 22:00 UTC.
    expect((await entry(await klass("2026-04-14T20:00:00.000Z"))).opensAt).toBe(
      "2026-04-07T22:00:00.000Z",
    );
    // And as the clocks go forward (4 October 2026): 8:00 am standard, for a class in summer time.
    expect((await entry(await klass("2026-10-07T19:00:00.000Z"))).opensAt).toBe(
      "2026-09-30T22:00:00.000Z",
    );
    const k = await klass(AFTER);
    const who = await person();
    const early = await refused(casual(k, who, "2026-03-31T20:59:59.000Z"));
    expect(early.details).toMatchObject({
      rule: "state_window_not_open",
      opensAt: "2026-03-31T21:00:00.000Z",
    });
    await casual(k, who, "2026-03-31T21:00:00.000Z");
  });

  it("at the same time of day when no time is set, and half a day is twelve hours", async () => {
    expect((await entry(await klass(AFTER))).opensAt).toBe("2026-03-31T19:00:00.000Z");
    await setting({ opensDays: 10.5 });
    expect((await entry(await klass("2026-03-20T20:00:00.000Z"))).opensAt).toBe(
      "2026-03-10T08:00:00.000Z",
    );
  });

  it("never at a time after the class itself: the day before then", async () => {
    await setting({ opensDays: 0, opensMinute: 480 });
    // 6:00 am on 21 March, in summer time.
    expect((await entry(await klass("2026-03-20T19:00:00.000Z"))).opensAt).toBe(
      "2026-03-19T21:00:00.000Z",
    );
  });

  it("a class type's own time and days win over the settings", async () => {
    await setting({ opensMinute: 480 });
    const k = await klass("2026-03-20T19:00:00.000Z", { kind: { opensDays: 2, opensMinute: 720 } });
    expect((await entry(k)).opensAt).toBe("2026-03-19T01:00:00.000Z");
  });
});

describe("different for a plan", () => {
  // Ten days after NOW, at 6:00 am in Sydney.
  const TEN = "2026-03-11T19:00:00.000Z";
  it("a member on a 14 day plan books 10 days out; without one it opens at 7", async () => {
    const k = await klass(TEN);
    const member = await person();
    await plan(member, { opensDays: 14 });
    await book({ klass: k, person: member });
    const dropIn = await person();
    const early = await refused(casual(k, dropIn));
    expect(early.details).toMatchObject({
      rule: "state_window_not_open",
      opensAt: "2026-03-04T19:00:00.000Z",
    });
  });

  it("the longest of what they hold wins, a plan with no number has the usual one", async () => {
    const k = await klass(TEN);
    const who = await person();
    await plan(who, { opensDays: 3 });
    expect((await entry(k, who)).opensAt).toBe("2026-03-08T19:00:00.000Z");
    await plan(who, {});
    expect((await entry(k, who)).opensAt).toBe("2026-03-04T19:00:00.000Z");
    await plan(who, { opensDays: 30 });
    expect((await entry(k, who)).opensAt).toBe("2026-02-09T19:00:00.000Z");
  });

  it("only a plan that covers the class counts, used up or not", async () => {
    const k = await klass(TEN);
    const other = await create(KIND, { name: unique("Other") });
    const who = await person();
    const planId = await create(PLAN, { name: unique("Plan"), opensDays: 14 });
    await create(MEMBERSHIP, { name: "Other only", person: who, plan: planId, kinds: [other] });
    await setting({ casualDays: 5 });
    expect((await entry(k, who)).opensAt).toBe("2026-03-06T19:00:00.000Z");
    await create(MEMBERSHIP, { name: "None left", person: who, plan: planId, uses: 0 });
    expect((await entry(k, who)).opensAt).toBe("2026-02-25T19:00:00.000Z");
  });

  it("someone paying per class has their own days and closing time when they are set", async () => {
    await setting({ casualDays: 2, casualCloses: 120, closesMinutes: 30 });
    const k = await klass(TEN);
    const casualOne = await entry(k, await person());
    expect(casualOne).toMatchObject({
      opensAt: "2026-03-09T19:00:00.000Z",
      closesAt: "2026-03-11T17:00:00.000Z",
      // And what a plan would give them, for the refusal to say.
      opens: { holds: false, days: 2, holderDays: 7 },
    });
    const member = await person();
    await plan(member, { closesMinutes: 5 });
    expect(await entry(k, member)).toMatchObject({
      opensAt: "2026-03-04T19:00:00.000Z",
      closesAt: "2026-03-11T18:55:00.000Z",
      opens: { holds: true, days: 7, holderDays: 7 },
    });
  });

  it("a class type's own number stands beside the plan's: the longer wins", async () => {
    const long = await klass(TEN, { kind: { opensDays: 60 } });
    const short = await klass(TEN, { kind: { opensDays: 1 } });
    const who = await person();
    await plan(who, { opensDays: 14 });
    expect((await entry(long, who)).opensAt).toBe("2026-01-10T19:00:00.000Z");
    expect((await entry(short, who)).opensAt).toBe("2026-02-25T19:00:00.000Z");
    // Nobody's plan: the class type's own, whatever paying per class is.
    await setting({ casualDays: 5 });
    expect((await entry(short, await person())).opensAt).toBe("2026-03-10T19:00:00.000Z");
  });
});

describe("limits", () => {
  const DAY1 = "2026-03-04T22:00:00.000Z"; // 9:00 am on Thursday 5 March in Sydney
  const plus = (iso: string, minutes: number) =>
    new Date(Date.parse(iso) + minutes * 60_000).toISOString();

  it("without a setting there are none: a gym already running keeps what it had", async () => {
    const who = await person();
    await casual(await klass(DAY1), who);
    await casual(await klass(DAY1), who);
    await casual(await klass(plus(DAY1, 60)), who);
    expect(await activeOf(who)).toBe(3);
  });

  it("the most at once: the next is refused naming the limit; a cancel frees one", async () => {
    await setting({ atOnce: 2 });
    const who = await person();
    const first = await casual(await klass(DAY1), who);
    await casual(await klass(plus(DAY1, 1440)), who);
    const third = await klass(plus(DAY1, 2880));
    const no = await refused(casual(third, who));
    expect(no.details).toMatchObject({ rule: "limit_at_once", most: 2, count: 2 });
    await invoke(
      "record.update",
      { object: BOOKING, id: first, values: { state: "cancelled" } },
      at(NOW),
    );
    await casual(third, who);
    // One that has ended counts no more.
    const later = plus(DAY1, 1440 + 61);
    await casual(await klass(plus(DAY1, 4320)), who, later);
  });

  it("the most in a day, by the class's own day", async () => {
    await setting({ inDay: 1 });
    const who = await person();
    // 11:00 pm on the 5th and 00:30 on the 6th in Sydney: two days, an hour and a half apart.
    await casual(await klass("2026-03-05T12:00:00.000Z"), who);
    await casual(await klass("2026-03-05T13:30:00.000Z"), who);
    const no = await refused(casual(await klass("2026-03-05T20:00:00.000Z"), who));
    expect(no.details).toMatchObject({ rule: "limit_in_day", most: 1, count: 1 });
  });

  it("two at the same time, naming the other; one ending as the next starts is fine", async () => {
    await setting({ overlap: false });
    const who = await person();
    await casual(await klass(DAY1, { name: "Spin" }), who);
    const no = await refused(casual(await klass(plus(DAY1, 30)), who));
    expect(no.details).toMatchObject({ rule: "limit_overlap", other: { title: "Spin" } });
    await casual(await klass(plus(DAY1, 60)), who);
  });

  it("two in a row, when a gym says so", async () => {
    await setting({ inRow: 15 });
    const who = await person();
    await casual(await klass(DAY1, { name: "Spin" }), who);
    for (const start of [plus(DAY1, 60), plus(DAY1, 75), plus(DAY1, -60)]) {
      const no = await refused(casual(await klass(start), who));
      expect(no.details).toMatchObject({
        rule: "limit_in_row",
        most: 15,
        other: { title: "Spin" },
      });
    }
    await casual(await klass(plus(DAY1, 76)), who);
  });

  it("waiting counts, and taking the place it waited for is not judged again", async () => {
    await setting({ atOnce: 1 });
    const who = await person();
    const full = await klass(DAY1, { places: 1 });
    const holder = await casual(full, await person());
    const waiting = await casual(full, who, NOW, { state: "waiting" });
    const no = await refused(casual(await klass(plus(DAY1, 1440)), who));
    expect(no.details).toMatchObject({ rule: "limit_at_once" });
    await invoke(
      "record.update",
      { object: BOOKING, id: holder, values: { state: "cancelled" } },
      at(NOW),
    );
    await invoke(
      "waitlist.promote",
      { object: BOOKING, id: waiting, on: full },
      {
        ...at(NOW),
        actor: "automation",
        origin: { surface: "system", automationId: "system.waitlist" },
      },
    );
    expect(await activeOf(who)).toBe(1);
  });

  it("staff and the host are not bound; staff read what it passes", async () => {
    await setting({ atOnce: 1, inDay: 1, inRow: 30, overlap: false });
    const who = await person();
    await casual(await klass(DAY1, { name: "Spin" }), who);
    const over = await klass(plus(DAY1, 30));
    expect((await entry(over, who)).limits).toMatchObject([
      { rule: "overlap", other: { title: "Spin" } },
      { rule: "in_day", most: 1, count: 1 },
      { rule: "at_once", most: 1, count: 1 },
    ]);
    await fixtures.invoke(
      "fixture.brlhost",
      { values: { klass: over, person: who, paidOtherwise: true } },
      at(NOW),
    );
    expect(await activeOf(who)).toBe(2);
  });

  it("staff changing someone's class do not read the one it leaves", async () => {
    await setting({ atOnce: 1, overlap: false });
    const who = await person();
    const first = await casual(await klass(DAY1), who);
    const over = await klass(plus(DAY1, 30));
    expect((await entry(over, who)).limits).toHaveLength(2);
    const { entries } = await invoke(
      "capacity.entry",
      { object: KLASS, ids: [over], person: who, leaving: first },
      at(NOW),
    );
    expect(entries[0]?.limits).toEqual([]);
  });

  it("someone already booked on the class is told so, not that it clashes with itself", async () => {
    await setting({ overlap: false });
    const who = await person();
    const k = await klass(DAY1);
    await casual(k, who);
    expect((await refused(casual(k, who))).details).toMatchObject({ rule: "unique" });
  });

  it.each([
    ["at_once", { atOnce: 3 }, 1440, 3],
    ["in_day", { inDay: 2 }, 61, 2],
    ["overlap", { overlap: false }, 0, 1],
    ["in_row", { inRow: 30 }, 60, 1],
  ] as const)("bookings at the same moment never go past %s", async (rule, value, step, most) => {
    await setting({ opensDays: 30, ...value });
    const who = await person();
    // Every class lands on the same Sydney day for in_day: 9:00 am onwards, an hour apart.
    const count = rule === "in_row" ? 2 : 6;
    const classes = [];
    for (let i = 0; i < count; i++) classes.push(await klass(plus(DAY1, i * step)));
    const results = await Promise.allSettled(classes.map((k) => casual(k, who)));
    const kept = results.filter((r) => r.status === "fulfilled").length;
    expect(kept).toBe(most);
    expect(await activeOf(who)).toBe(most);
    for (const r of results) {
      if (r.status === "rejected") {
        expect((r.reason as { details: { rule: string } }).details.rule).toBe(`limit_${rule}`);
      }
    }
  });

  it("the database refuses one the read before it did not see", async () => {
    await setting({ atOnce: 1 });
    const who = await person();
    const [a, b] = [await klass(DAY1), await klass(plus(DAY1, 1440))];
    // A handle that lets another booking commit after the counted records are read.
    usual.set(who, plan(who));
    await usual.get(who);
    let done = false;
    const slow = {
      ...db,
      query: new Proxy(db.query, {
        get(target, key) {
          const value = Reflect.get(target, key);
          if (key !== "executeQuery")
            return typeof value === "function" ? value.bind(target) : value;
          return async (query: { sql: string }) => {
            const rows = await (value as (q: unknown) => Promise<unknown>).call(target, query);
            if (!done && query.sql.includes("on_id")) {
              done = true;
              await casual(b, who);
            }
            return rows;
          };
        },
      }),
    };
    const no = await refused(
      fixtures.invoke(
        "fixture.brlcustomer",
        { values: { klass: a, person: who } },
        { ...at(NOW), db: slow as typeof db },
      ),
    );
    expect(done).toBe(true);
    expect(no.details).toMatchObject({ rule: "limit_at_once" });
    expect(await activeOf(who)).toBe(1);
  });
});

describe("a class moved over another", () => {
  it("keeps both, and names who is in two places at once", async () => {
    await setting({ overlap: false });
    const who = await person();
    const a = await klass("2026-03-04T22:00:00.000Z", { name: "Spin" });
    const b = await klass("2026-03-05T22:00:00.000Z");
    await casual(a, who);
    await casual(b, who);
    await casual(b, await person());
    const ask = (startsAt: string, endsAt: string) =>
      invoke("capacity.clashes", { object: KLASS, ids: [b], startsAt, endsAt }, at(NOW));
    expect(await ask("2026-03-04T22:30:00.000Z", "2026-03-04T23:30:00.000Z")).toMatchObject({
      clashes: [{ on: b, person: { id: who }, other: { title: "Spin" } }],
    });
    expect(await ask("2026-03-04T23:00:00.000Z", "2026-03-05T00:00:00.000Z")).toEqual({
      clashes: [],
    });
    await invoke(
      "record.update",
      {
        object: KLASS,
        id: b,
        values: { startsAt: "2026-03-04T22:30:00.000Z", endsAt: "2026-03-04T23:30:00.000Z" },
      },
      at(NOW),
    );
    expect(await activeOf(who)).toBe(2);
    // As they are now, each names the other.
    const now = await invoke("capacity.clashes", { object: KLASS, ids: [a, b] }, at(NOW));
    expect(now.clashes.map((c) => c.on)).toEqual([a, b]);
  });
});

describe("who may ask", () => {
  it("a customer about themselves, never about another; the public get the usual times", async () => {
    await installShop();
    const a = await createCustomer(admin, "A");
    const b = await createCustomer(admin, "B");
    await plan(b.principal.personId, { opensDays: 30 });
    const k = await klass("2026-03-11T19:00:00.000Z");
    const ask = (principal: unknown, person?: string) =>
      invokeByName("capacity.entry", { object: KLASS, ids: [k], ...(person ? { person } : {}) }, {
        principal,
        db,
        clock: () => new Date(NOW),
      } as never);
    expect(await ask(a.principal)).toMatchObject({
      entries: [{ id: k, opensAt: "2026-03-04T19:00:00.000Z" }],
    });
    expect(await ask(b.principal)).toMatchObject({
      entries: [{ opensAt: "2026-02-09T19:00:00.000Z" }],
    });
    expect(await ask({ kind: "public" })).toMatchObject({
      entries: [{ opensAt: "2026-03-04T19:00:00.000Z", limits: [] }],
    });
    await expect(ask(a.principal, b.principal.personId)).rejects.toMatchObject({
      code: "not_found",
    });
    await expect(ask({ kind: "public" }, b.principal.personId)).rejects.toMatchObject({
      code: "forbidden",
    });
  });
});

describe("a member changing to another time (ADR 2262)", () => {
  const FIRST = "2026-03-03T07:00:00.000Z";
  const OTHER = "2026-03-04T07:00:00.000Z";
  const stateOf = async (id: string) =>
    (await rawSql.first<{ state: string }>(`SELECT state FROM x_${ext}_booking WHERE id = ?`, id))
      ?.state;

  it("holds the new place and gives the old one up together, inside the limit", async () => {
    await setting({ atOnce: 1 });
    const who = await person();
    const old = await casual(await klass(FIRST), who);
    const made = await casual(await klass(OTHER), who, NOW, { movedFrom: old });
    expect(await stateOf(old)).toBe("moved");
    expect(await stateOf(made)).toBe("booked");
  });

  it("to a full class changes nothing", async () => {
    const who = await person();
    const old = await casual(await klass(FIRST), who);
    const full = await klass(OTHER, { places: 1 });
    await casual(full, await person());
    const error = await refused(casual(full, who, NOW, { movedFrom: old }));
    expect(error.details).toMatchObject({ rule: "capacity" });
    expect(await stateOf(old)).toBe("booked");
    expect(await activeOf(who)).toBe(1);
  });

  it("is refused once a cancel would be late, and to a class not open yet", async () => {
    const who = await person();
    const old = await casual(await klass(FIRST), who);
    const other = await klass(OTHER);
    const late = await refused(casual(other, who, "2026-03-03T06:00:01.000Z", { movedFrom: old }));
    expect(late.details).toMatchObject({ rule: "state_window_closed" });
    const far = await klass("2026-03-20T07:00:00.000Z");
    const early = await refused(casual(far, who, NOW, { movedFrom: old }));
    expect(early.details).toMatchObject({ rule: "state_window_not_open" });
    expect(await stateOf(old)).toBe("booked");
  });

  it("is refused where the business turned it off", async () => {
    await setting({ changes: false });
    const who = await person();
    const old = await casual(await klass(FIRST), who);
    const error = await refused(casual(await klass(OTHER), who, NOW, { movedFrom: old }));
    expect(error.details).toMatchObject({ rule: "state_staff_only" });
    expect(await stateOf(old)).toBe("booked");
  });

  it("never someone else's: it is a booking that is not there", async () => {
    const old = await casual(await klass(FIRST), await person());
    const error = await refused(
      casual(await klass(OTHER), await person(), NOW, { movedFrom: old }),
    );
    expect(error.code).toBe("not_found");
    expect(await stateOf(old)).toBe("booked");
  });

  it("takes a boolean setting, on a move by a customer", () => {
    const broken = JSON.parse(JSON.stringify(fixture("badmove")));
    broken.objects.booking.states.moves[2].customerIf = "atOnce";
    expect(validateManifest(broken).issues.map((i) => i.path)).toContain(
      "objects.booking.states.moves.2.customerIf",
    );
  });
});
