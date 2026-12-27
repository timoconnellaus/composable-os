// Stage 166 (ADR 2260), on a fixture weekly class, class, plan, membership, booking and repeat: the
// host books someone's place at one weekday and local time as booking opens for them, in the order
// the repeats were set, by the rules their own press would meet. Every clock is injected.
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
  MAIN_LOCATION_ID,
  newId,
  requireExtensionObject,
  runRepeatsDue,
  updateRecordAsHost,
} from "../src/index.ts";
import { rawSql } from "./database.ts";
import { extId, manifest, reconcile } from "./extension-helpers.ts";
import { context, createUser, db, refusal as refused, unique } from "./helpers.ts";

const ext = extId("rpt");
const name = (local: string) => `${ext}.${local}`;
const ZONE = "Australia/Sydney";
const number = (label: string, more = {}) => ({ type: "number", label, ...more }) as const;
const hosts = { readOnly: true } as const;
const window = {
  from: {
    at: "klass.startsAt",
    daysBefore: { setting: "opensDays", held: "opensDays" },
    zone: "klass.tz",
  },
  until: "klass.startsAt",
};

const fixture = (id: string) =>
  manifest(id, {
    settings: {
      opensDays: { type: "number", label: "Opens", default: 7 },
      atOnce: { type: "number", label: "At once" },
      kept: { type: "number", label: "Kept for repeats" },
      allowed: {
        type: "select",
        label: "Repeats",
        default: "everyone",
        options: ["everyone", "plans", "nobody"].map((value) => ({ value, label: value })),
      },
    },
    objects: {
      kind: {
        label: "Kind",
        plural: "Kinds",
        titleField: "name",
        fields: { name: { type: "text", label: "Name", required: true } },
      },
      weekly: {
        label: "Weekly",
        plural: "Weeklies",
        titleField: "name",
        fields: {
          name: { type: "text", label: "Name", required: true },
          kind: { type: "relation", label: "Kind", to: `${id}.kind` },
          days: {
            type: "multiSelect",
            label: "Days",
            required: true,
            options: ["mon", "tue", "wed", "thu", "fri", "sat", "sun"].map((value) => ({
              value,
              label: value,
            })),
          },
          time: { type: "text", label: "Time", format: "timeOfDay", required: true },
          length: number("Length", { required: true }),
          first: { type: "date", label: "First", required: true },
          tz: { type: "timezone", label: "Zone" },
          location: { type: "relation", label: "Location", to: "location", required: true },
        },
        located: { field: "location" },
        recurring: {
          generates: "klass",
          link: "weekly",
          rule: { weekdays: "days", time: "time", length: "length", from: "first", zone: "tz" },
          into: { starts: "startsAt", ends: "endsAt", zone: "tz", changed: "changed" },
          copy: { kind: "kind", name: "name", location: "location" },
          cancel: "off",
        },
      },
      klass: {
        label: "Class",
        plural: "Classes",
        titleField: "name",
        fields: {
          name: { type: "text", label: "Name", required: true },
          kind: { type: "relation", label: "Kind", to: `${id}.kind` },
          weekly: { type: "relation", label: "Weekly", to: `${id}.weekly`, ...hosts },
          startsAt: { type: "datetime", label: "Starts at" },
          endsAt: { type: "datetime", label: "Ends at" },
          tz: { type: "timezone", label: "Zone" },
          places: number("Places"),
          location: { type: "relation", label: "Location", to: "location", required: true },
          changed: { type: "boolean", label: "Changed", ...hosts },
          state: {
            type: "select",
            label: "State",
            options: ["on", "off"].map((value) => ({ value, label: value })),
          },
          closed: { type: "formula", label: "Closed", expression: 'coalesce(state, "on") != "on"' },
        },
        states: {
          field: "state",
          initial: "on",
          moves: [{ from: "on", to: "off", by: ["staff", "host"], final: true }],
        },
        capacity: { places: "places" },
        located: { field: "location" },
      },
      membership: {
        label: "Membership",
        plural: "Memberships",
        titleField: "name",
        fields: {
          name: { type: "text", label: "Name" },
          person: { type: "relation", label: "Person", to: "person", required: true },
          uses: number("Uses"),
          opensDays: number("Opens"),
          repeats: { type: "boolean", label: "Repeats" },
          state: {
            type: "select",
            label: "State",
            options: ["live", "paused"].map((value) => ({ value, label: value })),
          },
        },
        states: {
          field: "state",
          initial: "live",
          moves: [
            { from: "live", to: "paused", by: ["staff"] },
            { from: "paused", to: "live", by: ["staff"] },
          ],
        },
        allowance: {
          holds: {
            person: "person",
            uses: "uses",
            per: "total",
            emptyIsUnlimited: true,
            live: ["live"],
            spendsOn: { object: "booking" },
            windows: { opensDays: "opensDays", repeats: "repeats" },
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
          repeat: { type: "relation", label: "Repeat", to: `${id}.repeat`, ...hosts },
          state: {
            type: "select",
            label: "State",
            options: ["booked", "waiting", "cancelled"].map((value) => ({ value, label: value })),
          },
        },
        states: {
          field: "state",
          initial: "booked",
          create: {
            in: { waiting: ["staff", "customer", "host"] },
            window,
            closed: "klass.closed",
          },
          moves: [
            { from: "waiting", to: "booked", by: ["host"] },
            {
              from: ["booked", "waiting"],
              to: "cancelled",
              by: ["staff", "customer"],
              final: true,
            },
          ],
        },
        claims: {
          on: "klass",
          confirmed: ["booked"],
          waitlist: { state: "waiting", promote: "booked", until: "klass.startsAt" },
        },
        unique: [{ fields: ["person", "klass"], states: ["booked", "waiting"] }],
        personRules: { person: "person", enter: ["booked"], at: "klass.startsAt" },
        limits: {
          person: "person",
          states: ["booked", "waiting"],
          starts: "klass.startsAt",
          ends: "klass.endsAt",
          zone: "klass.tz",
          atOnce: "atOnce",
        },
        allowance: {
          spends: {
            person: "person",
            holder: "holder",
            spendIn: ["booked"],
            returnIn: ["cancelled"],
            at: "klass.startsAt",
          },
        },
      },
      repeat: {
        label: "Repeat",
        plural: "Repeats",
        titleField: "name",
        fields: {
          name: { type: "text", label: "Name" },
          person: { type: "relation", label: "Person", to: "person", required: true },
          kind: { type: "relation", label: "Kind", to: `${id}.kind`, required: true },
          location: { type: "relation", label: "Location", to: "location", required: true },
          weekday: number("Weekday", { required: true }),
          minute: number("Minute", { required: true }),
          from: { type: "date", label: "From" },
          until: { type: "date", label: "Until" },
          skips: { type: "longText", label: "Skips" },
          waits: { type: "boolean", label: "Waits" },
          setAt: { type: "datetime", label: "Set", ...hosts },
          weekly: { type: "relation", label: "Weekly", to: `${id}.weekly`, ...hosts },
          newWeekday: number("New weekday", hosts),
          newMinute: number("New minute", hosts),
          through: { type: "datetime", label: "Through", ...hosts },
          nextAt: { type: "datetime", label: "Next", ...hosts },
          lastOn: { type: "relation", label: "Last", to: `${id}.klass`, ...hosts },
          lastReason: { type: "text", label: "Why", ...hosts },
          lastAt: { type: "datetime", label: "When", ...hosts },
          state: {
            type: "select",
            label: "State",
            options: ["on", "asks", "over"].map((value) => ({ value, label: value })),
          },
        },
        located: { field: "location" },
        customer: { field: "person", read: ["state", "kind"], write: ["kind"] },
        states: {
          field: "state",
          initial: "on",
          moves: [
            { from: "on", to: "asks", by: ["host"] },
            { from: ["on", "asks"], to: "over", by: ["staff", "customer"], final: true },
          ],
        },
        repeats: {
          makes: "booking",
          link: "repeat",
          person: "person",
          of: "kind",
          weekday: "weekday",
          minute: "minute",
          on: { starts: "startsAt", zone: "tz", of: "kind", series: "weekly" },
          from: "from",
          until: "until",
          skips: "skips",
          waits: "waits",
          setAt: "setAt",
          series: "weekly",
          suggests: { weekday: "newWeekday", minute: "newMinute" },
          state: "on",
          asks: "asks",
          through: "through",
          nextAt: "nextAt",
          last: { on: "lastOn", reason: "lastReason", at: "lastAt" },
          kept: "kept",
          allowed: { setting: "allowed", held: "repeats" },
        },
      },
    },
  });

let admin: ActingUser;
/** A Monday, ten in the morning in Sydney. */
const NOW = "2026-03-01T23:00:00.000Z";
const at = (now: string) => context(admin, { clock: () => new Date(now) });

const makeAsCustomer = defineOperation({
  name: "fixture.rptcustomer",
  description: "Test fixture: creates a record as a customer's write is judged.",
  input: z.object({ object: z.string(), values: z.record(z.string(), z.unknown()) }),
  output: z.object({ id: z.string() }),
  permission: "records:write",
  risk: "write",
  async handler(input, ctx) {
    const object = requireExtensionObject(input.object);
    return { id: await createRecord(ctx, object, input.values, { by: "customer" }) };
  },
});
const makeAsHost = defineOperation({
  name: "fixture.rpthost",
  description: "Test fixture: creates or changes a record as the host.",
  input: z.object({
    object: z.string(),
    id: z.string().optional(),
    values: z.record(z.string(), z.unknown()),
  }),
  output: z.object({ id: z.string() }),
  permission: "records:write",
  risk: "write",
  async handler(input, ctx) {
    if (input.id) {
      await updateRecordAsHost(ctx, input.object, input.id, input.values);
      return { id: input.id };
    }
    const object = requireExtensionObject(input.object);
    return { id: await createRecord(ctx, object, input.values, { by: "host" }) };
  },
});
const fixtures = createInvoker(
  createRegistry([...coreRegistry.list(), makeAsCustomer, makeAsHost]),
);

const create = async (local: string, values: Record<string, unknown>, now = NOW) =>
  ((await invoke("record.create", { object: name(local), values }, at(now))) as { id: string }).id;
const asHost = async (local: string, values: Record<string, unknown>, now = NOW) =>
  (
    (await fixtures.invoke("fixture.rpthost", { object: name(local), values }, at(now))) as {
      id: string;
    }
  ).id;
const asCustomer = async (local: string, values: Record<string, unknown>, now = NOW) =>
  (
    (await fixtures.invoke("fixture.rptcustomer", { object: name(local), values }, at(now))) as {
      id: string;
    }
  ).id;

/** Someone with a membership that covers everything, unless `uses` says how much. */
async function member(more: Record<string, unknown> = {}) {
  const tag = unique("m");
  const made = await invoke(
    "person.create",
    { givenName: tag, emails: [{ email: `${tag}@repeats.example` }] },
    context(admin),
  );
  const membership = await create("membership", { name: tag, person: made.id, ...more });
  return { id: made.id as string, membership };
}

const kind = () => create("kind", { name: unique("Kind") });

async function klass(kindId: string, startsAt: string, more: Record<string, unknown> = {}) {
  return asHost("klass", {
    name: "Strength",
    kind: kindId,
    startsAt,
    endsAt: new Date(Date.parse(startsAt) + 3_600_000).toISOString(),
    tz: ZONE,
    places: 20,
    ...more,
  });
}

/** Every Tuesday at 5:30 pm, as set by its person at `setAt`. */
const TUESDAY = { weekday: 2, minute: 17 * 60 + 30 };
const repeat = (person: string, kindId: string, more: Record<string, unknown> = {}, now = NOW) =>
  create("repeat", { person, kind: kindId, ...TUESDAY, ...more }, now);

const tick = (now: string, max?: number) =>
  runRepeatsDue(db, { clock: () => new Date(now), ...(max ? { max } : {}) });

const bookingsOn = async (klassId: string) =>
  (
    await rawSql.all<{ person: string; state: string; repeat: string | null }>(
      `SELECT person, state, repeat FROM x_${ext}_booking WHERE klass = ? ORDER BY created_at, id`,
      klassId,
    )
  ).map((r) => ({ ...r }));
/** A repeat's values by field name. */
async function row(id: string): Promise<Record<string, unknown>> {
  const { values } = (await invoke("record.get", { object: name("repeat"), id }, at(NOW))) as {
    values: Record<string, unknown>;
  };
  return values;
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
beforeEach(async () => {
  await setting({});
  // Each test's repeats are its own.
  await rawSql.run(`DELETE FROM x_${ext}_repeat`);
});

// Tuesdays at 5:30 pm in Sydney (daylight time, until 5 April 2026).
const TUE_10 = "2026-03-10T06:30:00.000Z";
const TUE_17 = "2026-03-17T06:30:00.000Z";
/** A week before the first: when booking opens for the 10th. */
const OPENS_10 = "2026-03-03T06:30:00.000Z";
const sooner = (iso: string, minutes: number) =>
  new Date(Date.parse(iso) - minutes * 60_000).toISOString();

describe("the declaration", () => {
  it("passes the contract, and its mistakes are named", () => {
    expect(validateManifest(fixture("okrpt")).issues).toEqual([]);
    const broken = JSON.parse(JSON.stringify(fixture("badrpt")));
    const { repeat: object, booking } = broken.objects;
    delete booking.fields.repeat.readOnly;
    Object.assign(object.repeats, {
      weekday: "name",
      series: "kind",
      asks: "over",
      kept: "allowed",
      allowed: { setting: "kept", held: "repeats" },
    });
    const paths = validateManifest(broken).issues.map((i) => i.path);
    for (const at of ["link", "weekday", "series", "asks", "kept", "allowed.setting"]) {
      expect(paths).toContain(`objects.repeat.repeats.${at}`);
    }
  });
});

describe("booking a repeat as booking opens", () => {
  it("books it a little before, once, and no sooner", async () => {
    const k = await kind();
    const [first, second] = [await klass(k, TUE_10), await klass(k, TUE_17)];
    const who = await member();
    const id = await repeat(who.id, k);
    expect(await tick(sooner(OPENS_10, 60))).toMatchObject({ looked: 1, booked: 0 });
    expect(await bookingsOn(first)).toEqual([]);
    // Not looked at again until it is nearly time.
    expect(await tick(sooner(OPENS_10, 30))).toMatchObject({ looked: 0 });
    expect(await tick(sooner(OPENS_10, 14))).toMatchObject({ booked: 1, failed: 0 });
    expect(await bookingsOn(first)).toEqual([{ person: who.id, state: "booked", repeat: id }]);
    expect(await bookingsOn(second)).toEqual([]);
    expect(await tick(OPENS_10)).toMatchObject({ booked: 0 });
    expect(await row(id)).toMatchObject({ lastOn: first, lastReason: null });
  });

  it("keeps the local time over the week the clocks change", async () => {
    const k = await kind();
    // Sydney leaves daylight time on Sunday 5 April 2026: 5:30 pm is an hour later in UTC.
    const after = await klass(k, "2026-04-07T07:30:00.000Z");
    const wrong = await klass(k, "2026-04-07T06:30:00.000Z");
    const who = await member();
    await repeat(who.id, k);
    // It opens at 5:30 pm on the Tuesday before, still daylight time.
    const opens = "2026-03-31T06:30:00.000Z";
    await tick(sooner(opens, 20));
    expect(await bookingsOn(after)).toEqual([]);
    await tick(sooner(opens, 10));
    expect(await bookingsOn(after)).toHaveLength(1);
    expect(await bookingsOn(wrong)).toEqual([]);
  });

  it("opens for each person when their own plan says", async () => {
    const k = await kind();
    const on = await klass(k, TUE_17);
    const early = await member({ opensDays: 14 });
    const usual = await member();
    await repeat(usual.id, k);
    await repeat(early.id, k);
    await tick(OPENS_10);
    expect((await bookingsOn(on)).map((b) => b.person)).toEqual([early.id]);
  });

  it("gives 20 places to the first 20 who set one; the other 10 are told, or wait", async () => {
    const k = await kind();
    const on = await klass(k, TUE_10);
    const people: { id: string; repeat: string }[] = [];
    for (let i = 0; i < 30; i += 1) {
      const who = await member();
      // Set in the opposite order to the one they are made in, so only `setAt` can sort them.
      const id = await repeat(who.id, k, { waits: i % 2 === 0 }, sooner(NOW, i));
      people.push({ id: who.id, repeat: id });
    }
    people.reverse();
    const done = await tick(sooner(OPENS_10, 5));
    expect(done).toMatchObject({ booked: 20, waiting: 5, refused: 5, failed: 0 });
    const rows = await bookingsOn(on);
    const booked = rows.filter((r) => r.state === "booked").map((r) => r.person);
    expect(new Set(booked)).toEqual(new Set(people.slice(0, 20).map((p) => p.id)));
    expect(rows.filter((r) => r.state === "waiting")).toHaveLength(5);
    for (const p of people.slice(20)) {
      const { lastReason } = (await row(p.repeat)) as { lastReason: string };
      const waits = rows.some((r) => r.person === p.id);
      expect(lastReason).toBe(waits ? "waiting" : "capacity");
    }
  }, 120_000);

  it("never spends past a pack, says why, and tries again the next week", async () => {
    const k = await kind();
    const [first, second] = [await klass(k, TUE_10), await klass(k, TUE_17)];
    const who = await member({ uses: 1 });
    const id = await repeat(who.id, k);
    await tick(OPENS_10);
    await tick(TUE_10);
    expect(await bookingsOn(first)).toHaveLength(1);
    expect(await bookingsOn(second)).toEqual([]);
    expect(await row(id)).toMatchObject({
      state: "on",
      lastOn: second,
      lastReason: "no_uses_left",
    });
  });

  it("stops while a membership is paused and goes on after", async () => {
    const k = await kind();
    const [first, second] = [await klass(k, TUE_10), await klass(k, TUE_17)];
    const who = await member();
    const id = await repeat(who.id, k);
    const move = (state: string) =>
      invoke(
        "record.update",
        { object: name("membership"), id: who.membership, values: { state } },
        at(NOW),
      );
    await move("paused");
    await tick(OPENS_10);
    expect(await bookingsOn(first)).toEqual([]);
    expect(await row(id)).toMatchObject({ lastReason: "not_live" });
    await move("live");
    await tick(TUE_10);
    expect(await bookingsOn(second)).toHaveLength(1);
  });

  it("meets the limits, a hold and the kept places that anyone meets", async () => {
    const k = await kind();
    await setting({ atOnce: 1, kept: 1 });
    const [first, second] = [await klass(k, TUE_10), await klass(k, TUE_17)];
    const [a, b] = [await member(), await member()];
    const mine = await repeat(a.id, k);
    const theirs = await repeat(b.id, k, {}, sooner(NOW, -5));
    await tick(OPENS_10);
    expect((await bookingsOn(first)).map((r) => r.person)).toEqual([a.id]);
    expect(await row(theirs)).toMatchObject({ lastReason: "kept_taken" });
    // The next opens as the first starts, when it still counts.
    await tick(sooner(TUE_10, 10));
    expect((await bookingsOn(second)).map((r) => r.person)).toEqual([b.id]);
    expect(await row(mine)).toMatchObject({ lastReason: "limit_at_once" });
  });

  it("books nobody a health answer holds, says only that they are on hold, and goes on after", async () => {
    const k = await kind();
    const [first, second] = [await klass(k, TUE_10), await klass(k, TUE_17)];
    const who = await member();
    const id = await repeat(who.id, k, { waits: true });
    await invoke("health.settings.set", { on: true }, context(admin));
    const check = newId("healthCheck");
    await rawSql.run(
      `INSERT INTO core_health_check (id, person_id, source, need, state, opened_at)
       VALUES (?, ?, 'hurt', 'letter', 'open', ?)`,
      check,
      who.id,
      NOW,
    );
    try {
      await tick(OPENS_10);
      expect(await bookingsOn(first)).toEqual([]);
      expect(await row(id)).toMatchObject({ lastReason: "person_on_hold" });
      await rawSql.run("UPDATE core_health_check SET state = 'ok' WHERE id = ?", check);
      await tick(sooner(TUE_10, 10));
      expect((await bookingsOn(second)).map((r) => r.person)).toEqual([who.id]);
    } finally {
      await invoke("health.settings.set", { on: false }, context(admin));
    }
  });

  it("waits for a parent or guardian to sign for a child, and says so", async () => {
    const k = await kind();
    await klass(k, TUE_10);
    const second = await klass(k, TUE_17);
    const child = await member();
    const personId = child.id;
    await invoke("person.birthDate.set", { personId, birthDate: "2016-05-01" }, context(admin));
    await invoke("ages.updateSettings", { parentSigns: true }, context(admin));
    try {
      const id = await repeat(personId, k);
      await tick(OPENS_10);
      expect(await row(id)).toMatchObject({ lastReason: "guardian_signs" });
      await rawSql.run(
        `INSERT INTO core_guardian_signing (id, person_id, state, by, signer_name, relationship, statement, signed_at, created_at)
         VALUES (?, ?, 'signed', 'guardian', 'Fixture Parent', 'mother', 'I agree', ?, ?)`,
        newId("guardianSigning"),
        personId,
        NOW,
        NOW,
      );
      await tick(sooner(TUE_10, 10));
      expect((await bookingsOn(second)).map((r) => r.person)).toEqual([personId]);
    } finally {
      await invoke("ages.updateSettings", { parentSigns: false }, context(admin));
    }
  });

  it("leaves a booking someone made or cancelled themselves alone", async () => {
    const k = await kind();
    const on = await klass(k, TUE_10);
    const who = await member();
    await repeat(who.id, k);
    const own = await create("booking", { klass: on, person: who.id }, OPENS_10);
    await tick(OPENS_10);
    await invoke(
      "record.update",
      { object: name("booking"), id: own, values: { state: "cancelled" } },
      at(OPENS_10),
    );
    await rawSql.run(`UPDATE x_${ext}_repeat SET next_at = NULL`);
    await tick(sooner(OPENS_10, -90));
    expect(await bookingsOn(on)).toEqual([{ person: who.id, state: "cancelled", repeat: null }]);
  });

  it("skips a day left out, one outside its dates and a class called off", async () => {
    const k = await kind();
    const [first, second] = [await klass(k, TUE_10), await klass(k, TUE_17)];
    const [a, b, c] = [await member(), await member(), await member()];
    const skips = await repeat(a.id, k, { skips: "2026-03-10 2026-03-24" });
    await repeat(b.id, k, { until: "2026-03-10" });
    await tick(OPENS_10);
    expect((await bookingsOn(first)).map((r) => r.person)).toEqual([b.id]);
    await tick(TUE_10);
    expect((await bookingsOn(second)).map((r) => r.person)).toEqual([a.id]);
    expect(await row(skips)).toMatchObject({ lastReason: null });
    const off = await klass(k, "2026-03-24T06:30:00.000Z");
    await invoke(
      "record.update",
      { object: name("klass"), id: off, values: { state: "off" } },
      at(NOW),
    );
    const told = await repeat(c.id, k, { from: "2026-03-20" });
    await tick(TUE_17);
    expect(await bookingsOn(off)).toEqual([]);
    expect(await row(told)).toMatchObject({ state: "on", lastAt: null });
  });

  it("books nothing for a repeat that has ended, and two ticks at once book it once", async () => {
    const k = await kind();
    const on = await klass(k, TUE_10);
    const [a, b] = [await member(), await member()];
    const ended = await repeat(a.id, k);
    await invoke(
      "record.update",
      { object: name("repeat"), id: ended, values: { state: "over" } },
      at(NOW),
    );
    await repeat(b.id, k);
    await Promise.all([tick(OPENS_10), tick(OPENS_10)]);
    expect((await bookingsOn(on)).map((r) => r.person)).toEqual([b.id]);
  });
});

describe("a weekly class that changes", () => {
  const weekly = async (kindId: string) => {
    const id = await create("weekly", {
      name: "Strength",
      kind: kindId,
      days: ["tue"],
      time: "17:30",
      length: 60,
      first: "2026-03-10",
      tz: ZONE,
    });
    return id;
  };

  it("asks before it follows to a new time, and books nothing until then", async () => {
    const k = await kind();
    const series = await weekly(k);
    await klass(k, TUE_10, { weekly: series });
    const who = await member();
    const id = await repeat(who.id, k);
    expect(await row(id)).toMatchObject({ weekly: series });
    await rawSql.run(
      `UPDATE x_${ext}_klass SET starts_at = ? WHERE weekly = ?`,
      "2026-03-10T07:00:00.000Z",
      series,
    );
    expect(await tick(OPENS_10)).toMatchObject({ asked: 1, booked: 0 });
    expect(await row(id)).toMatchObject({
      state: "asks",
      newWeekday: 2,
      newMinute: 18 * 60,
    });
    expect(await tick(TUE_10)).toMatchObject({ looked: 0 });
  });

  it("goes on at the new time whatever the setting says by then", async () => {
    const k = await kind();
    const series = await weekly(k);
    await klass(k, TUE_10, { weekly: series });
    const [who, other] = [await member(), await member()];
    await repeat(who.id, k);
    await rawSql.run(
      `UPDATE x_${ext}_klass SET starts_at = ? WHERE weekly = ?`,
      "2026-03-10T07:00:00.000Z",
      series,
    );
    await tick(OPENS_10);
    const at6 = { kind: k, weekday: 2, minute: 18 * 60 };
    for (const allowed of ["nobody", "plans"]) {
      await setting({ allowed });
      // Only the one who was asked, and only to the time suggested.
      expect((await refused(asCustomer("repeat", { ...at6, person: other.id }))).details).toEqual({
        rule: "repeat",
        reason: allowed,
      });
    }
    await asCustomer("repeat", { ...at6, person: who.id });
  });

  /** The weekly class's own class of a day, moved by hand to another start. */
  const movedClass = async (kindId: string, series: string, day: string, startsAt: string) => {
    const id = await klass(kindId, startsAt, { weekly: series, changed: true });
    await rawSql.run(
      "INSERT INTO core_recurrence_occurrence (series_object, series_id, local_date, object_type, record_id, edited_at, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)",
      name("weekly"),
      series,
      day,
      name("klass"),
      id,
      NOW,
      NOW,
    );
    return id;
  };

  it("books the regular week between when one was moved past it, and tells of the one moved", async () => {
    const k = await kind();
    const series = await weekly(k);
    // Made for the 10th, now on Thursday the 19th; the 17th is as usual.
    const moved = await movedClass(k, series, "2026-03-10", "2026-03-19T06:30:00.000Z");
    const regular = await klass(k, TUE_17, { weekly: series });
    const next = await klass(k, "2026-03-24T06:30:00.000Z", { weekly: series });
    const who = await member();
    const id = await repeat(who.id, k);
    // The 17th opens first: the one moved is told then, before it is booked.
    expect(await tick(TUE_10)).toMatchObject({ booked: 1, refused: 1 });
    expect(await bookingsOn(regular)).toHaveLength(1);
    expect(await bookingsOn(moved)).toEqual([]);
    expect(await row(id)).toMatchObject({ lastOn: regular, through: TUE_17 });
    // Told once: not again as it opens itself.
    expect(await tick("2026-03-12T06:30:00.000Z")).toMatchObject({ booked: 0, refused: 0 });
    await tick(TUE_17);
    expect(await bookingsOn(next)).toHaveLength(1);
  });

  it("does not pass the regular week when the one moved opens first", async () => {
    const k = await kind();
    const series = await weekly(k);
    // Made for the 17th, now on Monday the 9th, before the regular 10th.
    const moved = await movedClass(k, series, "2026-03-17", "2026-03-09T06:30:00.000Z");
    const regular = await klass(k, TUE_10, { weekly: series });
    const who = await member();
    const id = await repeat(who.id, k);
    expect(await tick("2026-03-02T06:30:00.000Z")).toMatchObject({ booked: 0, refused: 1 });
    expect(await row(id)).toMatchObject({ lastOn: moved, lastReason: "class_moved" });
    expect(await tick(OPENS_10)).toMatchObject({ booked: 1, refused: 0 });
    expect(await bookingsOn(regular)).toHaveLength(1);
  });
});

describe("who may set one", () => {
  it("is of a class that is on, by someone the gym lets", async () => {
    const k = await kind();
    await klass(k, TUE_10);
    const [plain, plus] = [await member(), await member({ repeats: true })];
    const values = (person: string) => ({ person, kind: k, ...TUESDAY });
    const nothing = await refused(asCustomer("repeat", { ...values(plain.id), minute: 600 }));
    expect(nothing.details).toMatchObject({ rule: "repeat", reason: "no_class" });
    await setting({ allowed: "nobody" });
    expect((await refused(asCustomer("repeat", values(plain.id)))).details).toMatchObject({
      reason: "nobody",
    });
    await setting({ allowed: "plans" });
    expect((await refused(asCustomer("repeat", values(plain.id)))).details).toMatchObject({
      reason: "plans",
    });
    await asCustomer("repeat", values(plus.id));
    // Staff set one for anybody.
    await repeat(plain.id, k);
  });

  it("answers staff who may, and only the platform takes a step", async () => {
    const k = await kind();
    const on = await klass(k, TUE_10);
    const who = await member();
    await setting({ allowed: "plans" });
    expect(
      await invoke("repeat.may", { object: name("repeat"), on, person: who.id }, at(NOW)),
    ).toEqual({ may: false, why: "plans" });
    const id = await repeat(who.id, k);
    await expect(
      invoke("repeat.take", { object: name("repeat"), id, on }, at(NOW)),
    ).rejects.toThrow();
  });
});

// Stage 168 (ADR 2281): one weekday and time is two classes when there are two locations.
describe("at a location", () => {
  let harbour: string;
  beforeAll(async () => {
    const made = (await invoke(
      "location.create",
      { name: unique("Harbour Road "), timezone: ZONE },
      context(admin),
    )) as { id: string };
    harbour = made.id;
  });

  it("books the classes there, never the one at the same time elsewhere", async () => {
    const k = await kind();
    const main = await klass(k, TUE_10, { location: MAIN_LOCATION_ID });
    const there = await klass(k, TUE_10, { location: harbour });
    const [one, two] = [await member(), await member()];
    await repeat(one.id, k, { location: MAIN_LOCATION_ID });
    await repeat(two.id, k, { location: harbour });
    expect(await tick(OPENS_10)).toMatchObject({ booked: 2 });
    expect((await bookingsOn(main)).map((b) => b.person)).toEqual([one.id]);
    expect((await bookingsOn(there)).map((b) => b.person)).toEqual([two.id]);
  });

  it("is refused where the only class at that time is at another location", async () => {
    const k = await kind();
    await klass(k, TUE_10, { location: harbour });
    const who = await member();
    const error = await refused(repeat(who.id, k, { location: MAIN_LOCATION_ID }));
    expect(error.details).toMatchObject({ rule: "repeat", reason: "no_class" });
  });

  it("goes with its own weekly class to another location, and is there from then", async () => {
    const k = await kind();
    const series = await create("weekly", {
      name: "Strength",
      kind: k,
      days: ["tue"],
      time: "17:30",
      length: 60,
      first: "2026-03-10",
      tz: ZONE,
      location: MAIN_LOCATION_ID,
    });
    await rawSql.run(`DELETE FROM x_${ext}_klass WHERE weekly = ?`, series);
    await klass(k, TUE_10, { weekly: series, location: MAIN_LOCATION_ID });
    const second = await klass(k, TUE_17, { weekly: series, location: harbour });
    // Another class at the old place and time is not theirs.
    const other = await klass(k, TUE_17, { location: MAIN_LOCATION_ID });
    const who = await member();
    const id = await repeat(who.id, k, { location: MAIN_LOCATION_ID });
    expect(await tick(OPENS_10)).toMatchObject({ booked: 1 });
    expect(await tick(TUE_10)).toMatchObject({ booked: 1 });
    expect((await bookingsOn(second)).map((b) => b.person)).toEqual([who.id]);
    expect(await bookingsOn(other)).toEqual([]);
    expect(await row(id)).toMatchObject({ location: harbour });
  });
});
