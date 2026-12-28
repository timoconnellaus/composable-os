// Stage 164 (ADRs 2240 to 2242), on a fixture class type, class, pass and booking: what cancelling
// late and not turning up costs. A minute before the limit is free and a minute after is not, across
// a clock change; the night before, for early classes; the first miss of a year free and the second
// charged once, however often the sweep runs; staff letting someone off, before the fee was paid and
// after; three misses stop booking ahead and it lifts by itself; what never counts. The shipped
// Bookings pack: apps/runner/test/bookings-misses.test.ts. Every clock is injected.
import { cancelRuleFields, cancelStepAt, validateManifest } from "@composable-os/sdk";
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
  newId,
  requireExtensionObject,
  runMissesDue,
  updateRecordAsHost,
} from "../src/index.ts";
import { freeYearOf } from "../src/misses/count.ts";
import { updateRecord } from "../src/operations/record.ts";
import { heldWordsNow, personMay } from "../src/person-stops/may.ts";
import { rawSql } from "./database.ts";
import { extId, manifest, reconcile } from "./extension-helpers.ts";
import { context, createUser, db, refusal, unique } from "./helpers.ts";

const ext = extId("miss");
const KIND = `${ext}.kind`;
const KLASS = `${ext}.klass`;
const BOOKING = `${ext}.booking`;
const PASS = `${ext}.pass`;
const ZONE = "Australia/Sydney";
const STATES = [
  "booked",
  "waiting",
  "cancelled",
  "late",
  "late_back",
  "attended",
  "no_show",
  "no_show_back",
  "called_off",
];

const number = (label: string) => ({ type: "number", label }) as const;
const lateFrom = {
  at: "klass.startsAt",
  minutesBefore: { field: "klass.kind.lateMinutes", setting: "lateMinutes" },
  nightBefore: {
    startsBefore: { field: "klass.kind.earlyBefore", setting: "earlyBefore" },
    at: { field: "klass.kind.nightAt", setting: "nightAt" },
    unless: "klass.kind.lateMinutes",
  },
  zone: "klass.tz",
};
const costs = [
  { value: "uses", label: "Uses it" },
  { value: "no", label: "No" },
];

const fixture = (id: string) =>
  manifest(id, {
    settings: {
      lateMinutes: { type: "number", label: "Late", default: 240 },
      earlyBefore: { type: "number", label: "Early" },
      nightAt: { type: "number", label: "Night" },
      after: {
        type: "select",
        label: "After",
        options: costs,
        default: "uses",
        personApproves: true,
      },
      lateFee: { type: "number", label: "Late fee", personApproves: true },
      noShowFee: { type: "number", label: "No-show fee", personApproves: true },
      freeCount: { type: "number", label: "Free" },
      freeEach: { type: "boolean", label: "Each", default: false },
      freeYear: {
        type: "select",
        label: "Year",
        options: ["jan", "jul", "joined"].map((value) => ({ value, label: value })),
        default: "jan",
      },
      most: { type: "number", label: "Most" },
      days: { type: "number", label: "Days", default: 30 },
      stopDays: { type: "number", label: "Stop", default: 7 },
      cancels: { type: "boolean", label: "Cancels", default: false },
      sameDay: { type: "boolean", label: "Same day", default: true },
      givesBack: { type: "boolean", label: "Gives back", default: true },
    },
    objects: {
      kind: {
        label: "Kind",
        plural: "Kinds",
        titleField: "name",
        fields: {
          name: { type: "text", label: "Name", required: true },
          lateMinutes: number("Late"),
          earlyBefore: number("Early"),
          nightAt: number("Night"),
          lateFee: { type: "number", label: "Late fee", personApproves: true },
          after: { type: "select", label: "After", options: costs, personApproves: true },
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
      pass: {
        label: "Pass",
        plural: "Passes",
        titleField: "name",
        fields: {
          name: { type: "text", label: "Name" },
          person: { type: "relation", label: "Person", to: "person", required: true },
          uses: number("Uses"),
        },
        allowance: {
          holds: {
            person: "person",
            uses: "uses",
            per: "total",
            spendsOn: { object: "booking" },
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
          promotedAt: { type: "datetime", label: "Promoted", readOnly: true },
          state: {
            type: "select",
            label: "State",
            options: STATES.map((value) => ({ value, label: value })),
          },
          ...cancelRuleFields(),
        },
        customer: { field: "person", read: ["klass", "state"], write: [] },
        states: {
          field: "state",
          initial: "booked",
          create: { in: { waiting: ["staff", "customer"] } },
          requests: { cancel: ["cancelled", "late"] },
          moves: [
            { from: "waiting", to: "booked", by: ["host"] },
            {
              from: "booked",
              to: "cancelled",
              by: ["staff", "customer"],
              window: { until: lateFrom },
              bindsStaff: true,
              final: true,
            },
            {
              from: "booked",
              to: "late",
              by: ["staff", "customer"],
              window: { from: lateFrom, until: "klass.startsAt" },
            },
            { from: "late", to: "late_back", by: ["host"], final: true },
            { from: "booked", to: "attended", by: ["staff", "host"] },
            { from: "booked", to: "no_show", by: ["staff", "host"] },
            { from: "no_show", to: "attended", by: ["staff"] },
            { from: "no_show", to: "no_show_back", by: ["host"], final: true },
            { from: ["booked", "waiting", "late"], to: "called_off", by: ["host"], final: true },
          ],
        },
        claims: {
          on: "klass",
          confirmed: ["booked", "attended", "no_show"],
          waitlist: {
            state: "waiting",
            promote: "booked",
            until: "klass.startsAt",
            promotedAt: "promotedAt",
          },
        },
        personRules: {
          person: "person",
          enter: ["booked", "waiting"],
          at: "klass.startsAt",
          zone: "klass.tz",
          cancel: "called_off",
        },
        allowance: {
          spends: {
            person: "person",
            holder: "holder",
            spendIn: ["booked"],
            returnIn: ["cancelled", "late_back", "no_show_back", "called_off"],
            at: "klass.startsAt",
          },
        },
        cancelRule: {
          cancelled: "cancelled",
          late: "late",
          missed: "no_show",
          back: { late: "late_back", missed: "no_show_back" },
          starts: "klass.startsAt",
          ends: "klass.endsAt",
          zone: "klass.tz",
          title: "klass.name",
          steps: [
            {
              from: lateFrom,
              costs: { field: "klass.kind.after", setting: "after" },
              fee: { field: "klass.kind.lateFee", setting: "lateFee" },
            },
          ],
          missedFee: { setting: "noShowFee" },
          free: { count: "freeCount", each: "freeEach", year: "freeYear" },
          tooMany: {
            most: "most",
            days: "days",
            stopDays: "stopDays",
            cancels: "cancels",
            sameDay: "sameDay",
          },
          givesBack: "givesBack",
        },
      },
    },
  });

let admin: ActingUser;
// Monday 1 February 2027, 9:00 am in Sydney (UTC+11).
const NOW = "2027-01-31T22:00:00.000Z";
const MINUTE = 60_000;
const DAY = 86_400_000;
const plus = (iso: string, ms: number) => new Date(Date.parse(iso) + ms).toISOString();
const at = (now: string, extra = {}) => context(admin, { clock: () => new Date(now), ...extra });

const move = defineOperation({
  name: "fixture.missMove",
  description: "Test fixture: moves a booking as this mover's write is judged.",
  input: z.object({
    id: z.string(),
    by: z.enum(["customer", "staff", "host"]),
    values: z.record(z.string(), z.unknown()),
  }),
  output: z.object({ ok: z.boolean() }),
  permission: "records:write",
  risk: "write",
  async handler(input, ctx) {
    const object = requireExtensionObject(BOOKING);
    if (input.by === "host") await updateRecordAsHost(ctx, BOOKING, input.id, input.values);
    else await updateRecord(ctx, object, input.id, input.values, { by: input.by });
    return { ok: true };
  },
});
const make = defineOperation({
  name: "fixture.missMake",
  description: "Test fixture: creates a booking as a customer's write is judged.",
  input: z.object({ values: z.record(z.string(), z.unknown()) }),
  output: z.object({ id: z.string() }),
  permission: "records:write",
  risk: "write",
  async handler(input, ctx) {
    const object = requireExtensionObject(BOOKING);
    return { id: await createRecord(ctx, object, input.values, { by: "customer" }) };
  },
});
const fixtures = createInvoker(createRegistry([...coreRegistry.list(), move, make]));

const create = async (object: string, values: Record<string, unknown>, now = NOW) =>
  ((await invoke("record.create", { object, values }, at(now))) as { id: string }).id;
const values = async (id: string) =>
  (
    (await invoke("record.get", { object: BOOKING, id }, at(NOW))) as {
      values: Record<string, unknown>;
    }
  ).values;

async function person(): Promise<string> {
  const tag = unique("m");
  const made = await invoke(
    "person.create",
    { givenName: tag, emails: [{ email: `${tag}@misses.example` }] },
    context(admin),
  );
  const id = made.id as string;
  await create(PASS, { name: "Pass", person: id, uses: 20 });
  return id;
}

async function klass(
  startsAt: string,
  options: { kind?: Record<string, unknown>; places?: number } = {},
) {
  const kind = await create(KIND, { name: unique("Kind"), ...options.kind });
  return create(KLASS, {
    name: "Strength",
    kind,
    startsAt,
    endsAt: plus(startsAt, 60 * MINUTE),
    tz: ZONE,
    places: options.places ?? 10,
  });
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

const book = async (klassId: string, who: string, now = NOW) =>
  (
    (await fixtures.invoke(
      "fixture.missMake",
      { values: { klass: klassId, person: who } },
      at(now),
    )) as { id: string }
  ).id;
const cancel = async (id: string, now: string, by: "customer" | "staff" = "customer") => {
  await fixtures.invoke("fixture.missMove", { id, by, values: { state: "cancel" } }, at(now));
  return (await values(id)).state;
};
const to = (id: string, state: string, now: string, by: "staff" | "host" = "staff") =>
  fixtures.invoke("fixture.missMove", { id, by, values: { state } }, at(now));
const sweep = (now: string) => runMissesDue(db, { clock: () => new Date(now) });

/** The pack's own tool, as a person on the staff, an AI or a customer called it. */
const tool = (now = NOW, calledBy = "human") =>
  at(now, {
    actor: "extension",
    origin: { surface: "extension", extensionId: ext },
    extension: {
      id: ext,
      tool: {
        name: "letOff",
        humanOnly: true,
        permission: null,
        calledBy: { account: admin.id, actor: calledBy },
      },
      permissions: {
        read: [BOOKING, KLASS, "person"],
        write: [BOOKING],
        operations: ["misses.letOff", "misses.preview", "misses.mine"],
        modules: ["ops"],
      },
    },
  });
const letOff = (id: string, now: string) =>
  invoke("misses.letOff", { object: BOOKING, id, reason: "Car broke down" }, tool(now));
const preview = (id: string, now: string) =>
  invoke("misses.preview", { object: BOOKING, id }, tool(now)) as Promise<Record<string, unknown>>;

const charges = async (who: string) =>
  (
    await rawSql.all<{
      amount: number;
      state: string;
      title: string;
      id: string;
      order_id: string;
    }>(
      "SELECT id, amount, state, title, order_id FROM core_pending_charge WHERE person_id = ? ORDER BY created_at",
      who,
    )
  ).map((r) => ({ ...r, amount: Number(r.amount) }));
const used = async (who: string) =>
  Number(
    (
      await rawSql.first<{ n: number }>(
        "SELECT coalesce(sum(p.used), 0) AS n FROM core_allowance_period p JOIN core_allowance a ON a.record_id = p.record_id WHERE a.person_id = ?",
        who,
      )
    )?.n ?? 0,
  );
const credit = async (who: string) =>
  Number(
    (
      await rawSql.first<{ n: number }>(
        "SELECT coalesce(sum(e.amount), 0) AS n FROM core_stored_value_entry e JOIN core_stored_value v ON v.id = e.stored_value_id WHERE v.person_id = ? AND e.kind = 'issue'",
        who,
      )
    )?.n ?? 0,
  );
/** The database, with `meanwhile` committed just before the first write planned on it commits. */
function crossedBy(meanwhile: () => Promise<unknown>): typeof db {
  let fired = false;
  return Object.create(db, {
    batch: {
      value: async (...args: Parameters<typeof db.batch>) => {
        if (!fired) {
          fired = true;
          await meanwhile();
        }
        return db.batch(...args);
      },
    },
  });
}

/** A plan with a payment coming, so a fee waits for it. */
async function plan(who: string, payer = who) {
  await rawSql.run(
    `INSERT INTO core_subscription (id, payer_person_id, holder_person_id, placed_as, plan_object, plan_id,
      plan_title, amount, currency, "interval", state, provider, provider_ref, customer_ref,
      current_period_end, observed_at, created_at, updated_at)
     VALUES (?, ?, ?, 'staff', 'x.plan', 'p', 'Plan', 6400, 'AUD', 'week', 'active', 'fake', ?, 'cus', ?, ?, ?, ?)`,
    newId("subscription"),
    payer,
    who,
    unique("sub"),
    plus(NOW, 10 * DAY),
    NOW,
    NOW,
    NOW,
  );
}

/** Tuesday 2 February 2027, 5:30 pm in Sydney. */
const CLASS_AT = "2027-02-02T06:30:00.000Z";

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
  await invoke("order.settings.update", { currency: "AUD" }, context(admin));
  await invoke("settings.update", { timezone: ZONE }, context(admin));
}, 60_000);
beforeEach(() => setting({}));

describe("the declaration", () => {
  it("passes the contract, and its mistakes are named", () => {
    expect(validateManifest(fixture("okmiss")).issues).toEqual([]);
    const broken = JSON.parse(JSON.stringify(fixture("badmiss")));
    const rule = broken.objects.booking.cancelRule;
    rule.late = "gone";
    rule.back.missed = "attended";
    rule.ends = "klass.kind.lateMinutes";
    rule.steps[0].fee.setting = "after";
    rule.free.each = "freeCount";
    delete broken.settings.noShowFee.personApproves;
    delete broken.objects.booking.fields.missFee;
    const paths = validateManifest(broken).issues.map((i) => i.path);
    for (const path of [
      "late",
      "back.missed",
      "ends",
      "steps.0.fee.setting",
      "missedFee",
      "free.each",
    ]) {
      expect(paths).toContain(`objects.booking.cancelRule.${path}`);
    }
    expect(paths).toContain("objects.booking.fields.missFee");
  });

  it("reads the step that has begun last", () => {
    const steps = [
      { from: null, cost: "free", fee: null, charge: null, credit: null },
      { from: "2027-01-01T00:00:00.000Z", cost: "uses", fee: 500, charge: null, credit: null },
      { from: "2027-01-02T00:00:00.000Z", cost: "no", fee: null, charge: null, credit: null },
    ] as const;
    expect(cancelStepAt(steps, "2026-12-31T23:59:59.000Z")?.cost).toBe("free");
    expect(cancelStepAt(steps, "2027-01-01T00:00:00.000Z")?.fee).toBe(500);
    expect(cancelStepAt(steps, "2027-02-01T00:00:00.000Z")?.cost).toBe("no");
  });
});

describe("free to cancel until", () => {
  it("a minute before the limit is free and a minute after is not", async () => {
    const who = await person();
    const [a, b] = [await klass(CLASS_AT), await klass(CLASS_AT)];
    const [one, two] = [await book(a, who), await book(b, who)];
    expect(await used(who)).toBe(2);
    expect(await cancel(one, plus(CLASS_AT, -241 * MINUTE))).toBe("cancelled");
    expect(await cancel(two, plus(CLASS_AT, -239 * MINUTE))).toBe("late");
    expect(await used(who)).toBe(1);
  });

  it("the night before, at the clock's time on both sides of a clock change", async () => {
    // Clocks go back at 3:00 am on Sunday 4 April 2027: Saturday 9 pm is UTC+11, Sunday 6 am UTC+10.
    await setting({ earlyBefore: 540, nightAt: 1260 });
    const early = "2027-04-03T20:00:00.000Z";
    const cutoff = "2027-04-03T10:00:00.000Z";
    const who = await person();
    const [a, b] = [await klass(early), await klass(early)];
    const now = "2027-04-01T00:00:00.000Z";
    const [one, two] = [await book(a, who, now), await book(b, who, now)];
    expect(await cancel(one, plus(cutoff, -MINUTE))).toBe("cancelled");
    expect(await cancel(two, plus(cutoff, MINUTE))).toBe("late");
    // One at 9:00 am is not early: its limit is the hours before.
    const nine = await book(await klass("2027-04-03T23:00:00.000Z"), who, now);
    expect(await cancel(nine, plus("2027-04-03T23:00:00.000Z", -241 * MINUTE))).toBe("cancelled");
  });

  it("a kind of class with its own time before keeps it, early or not", async () => {
    await setting({ earlyBefore: 540, nightAt: 1260 });
    const who = await person();
    const early = "2027-02-02T19:00:00.000Z";
    const id = await book(await klass(early, { kind: { lateMinutes: 60 } }), who);
    expect(await cancel(id, plus(early, -61 * MINUTE))).toBe("cancelled");
    const own = await book(
      await klass(early, { kind: { lateMinutes: 60, earlyBefore: 480, nightAt: 1200 } }),
      who,
    );
    // Wed 6 am; 8:00 pm on Tuesday is 09:00Z.
    expect(await cancel(own, "2027-02-02T09:01:00.000Z")).toBe("late");
  });

  it("refuses a member, and never staff, where it can't be cancelled any more", async () => {
    const who = await person();
    const id = await book(await klass(CLASS_AT, { kind: { after: "no" } }), who);
    const late = plus(CLASS_AT, -60 * MINUTE);
    const said = await refusal(cancel(id, late));
    expect(said.message).toBe(
      "It can't be cancelled any more. Cancelling closed Tue 2 Feb, 1:30 pm.",
    );
    const direct = await refusal(
      fixtures.invoke(
        "fixture.missMove",
        { id, by: "customer", values: { state: "late" } },
        at(late),
      ),
    );
    expect(direct.details).toMatchObject({ rule: "state_window_closed" });
    expect(await cancel(id, late, "staff")).toBe("late");
  });
});

describe("what it costs", () => {
  /** Books and cancels an hour before a class `days` days after the first one. */
  async function miss(who: string, days: number, kind: Record<string, unknown> = {}) {
    const starts = plus(CLASS_AT, days * DAY);
    const id = await book(await klass(starts, { kind }), who, plus(starts, -2 * DAY));
    await cancel(id, plus(starts, -60 * MINUTE));
    return { id, starts };
  }

  it("the first of a year is free, the second $10, once, however often the sweep runs", async () => {
    await setting({ lateFee: 10 });
    const who = await person();
    await plan(who);
    const first = await miss(who, 0);
    expect(await preview(first.id, plus(first.starts, -MINUTE)).then((p) => p.cost)).toBe(
      "free_one",
    );
    // Nothing is settled before the class starts.
    await sweep(plus(first.starts, -MINUTE));
    expect((await values(first.id)).missOutcome ?? null).toBeNull();
    await sweep(first.starts);
    expect(await values(first.id)).toMatchObject({ missOutcome: "free", state: "late_back" });
    expect(await used(who)).toBe(0);

    const second = await miss(who, 1);
    await Promise.all([sweep(second.starts), sweep(second.starts)]);
    await sweep(plus(second.starts, MINUTE));
    expect(await values(second.id)).toMatchObject({
      missOutcome: "fee",
      missFee: 10,
      state: "late",
    });
    expect(await charges(who)).toMatchObject([
      { amount: 1000, state: "waiting", title: "Late cancel (Strength, Wed 3 Feb)" },
    ]);
    expect(await used(who)).toBe(1);
  });

  it("two before either has started: the first cancelled is the free one, whichever starts first", async () => {
    await setting({ lateFee: 10 });
    const who = await person();
    await plan(who);
    const later = await book(await klass(plus(CLASS_AT, 60 * MINUTE)), who);
    const sooner = await book(await klass(CLASS_AT), who);
    await cancel(later, plus(CLASS_AT, -90 * MINUTE));
    expect(await preview(sooner, plus(CLASS_AT, -80 * MINUTE))).toMatchObject({
      cost: "fee",
      fee: 1000,
    });
    await cancel(sooner, plus(CLASS_AT, -80 * MINUTE));
    await sweep(CLASS_AT);
    expect(await values(sooner)).toMatchObject({ missOutcome: "fee" });
    await sweep(plus(CLASS_AT, 60 * MINUTE));
    expect(await values(later)).toMatchObject({ missOutcome: "free" });
    expect(await charges(who)).toHaveLength(1);
  });

  it("charges what they were told, whatever the business has changed since", async () => {
    await setting({ lateFee: 10, freeCount: 0 });
    const who = await person();
    await plan(who);
    const { starts } = await miss(who, 0);
    await setting({ lateFee: 25, freeCount: 0 });
    await sweep(starts);
    expect((await charges(who)).map((c) => c.amount)).toEqual([1000]);
  });

  it("a free one they were told of stays free, whatever the business has changed since", async () => {
    await setting({ lateFee: 10 });
    const who = await person();
    await plan(who);
    const { id, starts } = await miss(who, 0);
    await setting({ lateFee: 10, freeCount: 0 });
    await sweep(starts);
    expect(await values(id)).toMatchObject({ missOutcome: "free", state: "late_back" });
    expect(await charges(who)).toEqual([]);
    expect(await used(who)).toBe(0);
  });

  it("told of a fee, it may still turn out to be a free one", async () => {
    await setting({ lateFee: 10, freeCount: 0 });
    const who = await person();
    await plan(who);
    const { id, starts } = await miss(who, 0);
    await setting({ lateFee: 10, freeCount: 1 });
    await sweep(starts);
    expect((await values(id)).missOutcome).toBe("free");
    expect(await charges(who)).toEqual([]);
  });

  it("with no fee and nothing set, the class is used and nothing else happens", async () => {
    const who = await person();
    const { id, starts } = await miss(who, 0);
    await sweep(starts);
    expect(await values(id)).toMatchObject({ missOutcome: "used", state: "late" });
    expect(await charges(who)).toEqual([]);
    expect((await personMay(db.query, who, starts)).book).toBe(true);
  });

  it("a no-show is settled half an hour after the end, and undone when they were there", async () => {
    await setting({ noShowFee: 20, freeCount: 0 });
    const who = await person();
    await plan(who);
    const id = await book(await klass(CLASS_AT), who);
    await to(id, "no_show", plus(CLASS_AT, 10 * MINUTE));
    await sweep(plus(CLASS_AT, 89 * MINUTE));
    expect(await charges(who)).toEqual([]);
    await sweep(plus(CLASS_AT, 90 * MINUTE));
    expect(await charges(who)).toMatchObject([
      { amount: 2000, state: "waiting", title: "No-show (Strength, Tue 2 Feb)" },
    ]);
    await to(id, "attended", plus(CLASS_AT, 100 * MINUTE));
    expect((await charges(who)).map((c) => c.state)).toEqual(["removed"]);
    expect((await values(id)).missOutcome ?? null).toBeNull();
  });

  it("goes on the payment of whoever pays for them", async () => {
    await setting({ lateFee: 10, freeCount: 0 });
    const [child, parent] = [await person(), await person()];
    await plan(child, parent);
    const { starts } = await miss(child, 0);
    await sweep(starts);
    expect(await charges(child)).toEqual([]);
    expect(await charges(parent)).toHaveLength(1);
  });

  it("a late cancel and a no-show each have a free one, where the business says so", async () => {
    await setting({ lateFee: 10, noShowFee: 20, freeEach: true });
    const who = await person();
    await plan(who);
    const late = await miss(who, 0);
    await sweep(late.starts);
    const starts = plus(CLASS_AT, DAY);
    const id = await book(await klass(starts), who, plus(starts, -DAY));
    await to(id, "no_show", plus(starts, MINUTE));
    await sweep(plus(starts, 90 * MINUTE));
    expect(await values(id)).toMatchObject({ missOutcome: "free", state: "no_show_back" });
    expect(await charges(who)).toEqual([]);
  });

  it("years run from 1 January, 1 July or the day they joined", () => {
    const on = (year: "jan" | "jul" | "joined", joined: string | null = null) =>
      freeYearOf("2027-03-01T00:00:00.000Z", ZONE, year, joined);
    expect(on("jan")).toMatchObject({ label: "2027", from: "2026-12-31T13:00:00.000Z" });
    expect(on("jul")).toMatchObject({ label: "2026 to 2027", from: "2026-06-30T14:00:00.000Z" });
    expect(on("joined", "2025-10-09T20:00:00.000Z")).toMatchObject({
      label: "2026 to 2027",
      from: "2026-10-09T13:00:00.000Z",
    });
  });

  it("put right while it is being settled: refused, then the fee comes off", async () => {
    await setting({ noShowFee: 20, freeCount: 0 });
    const who = await person();
    await plan(who);
    const id = await book(await klass(CLASS_AT), who);
    await to(id, "no_show", plus(CLASS_AT, 10 * MINUTE));
    const now = plus(CLASS_AT, 90 * MINUTE);
    const attended = (over = db) =>
      fixtures.invoke(
        "fixture.missMove",
        { id, by: "staff", values: { state: "attended" } },
        at(now, { db: over }),
      );
    expect((await refusal(attended(crossedBy(() => sweep(now))))).code).toBe("conflict");
    expect(await values(id)).toMatchObject({ state: "no_show", missOutcome: "fee" });
    await attended();
    expect((await charges(who)).map((c) => c.state)).toEqual(["removed"]);
  });

  describe("letting them off", () => {
    beforeEach(() => setting({ lateFee: 10, freeCount: 0, most: 3 }));

    it("while it is being settled: refused, then the fee comes off", async () => {
      const who = await person();
      await plan(who);
      const { id, starts } = await miss(who, 0);
      const crossed = invoke(
        "misses.letOff",
        { object: BOOKING, id, reason: "Car broke down" },
        { ...tool(starts), db: crossedBy(() => sweep(starts)) },
      );
      expect((await refusal(crossed)).code).toBe("conflict");
      expect((await values(id)).missOutcome).toBe("fee");
      expect((await charges(who)).map((c) => c.state)).toEqual(["waiting"]);
      expect(await letOff(id, starts)).toMatchObject({ fee: 10, visit: true });
      expect((await charges(who)).map((c) => c.state)).toEqual(["removed"]);
    });

    it("before the payment: the fee comes off, the class goes back and it stops counting", async () => {
      const who = await person();
      await plan(who);
      const { id, starts } = await miss(who, 0);
      await sweep(starts);
      expect(await used(who)).toBe(1);
      expect(await letOff(id, plus(starts, DAY))).toMatchObject({ fee: 10, visit: true });
      expect((await charges(who)).map((c) => c.state)).toEqual(["removed"]);
      expect(await used(who)).toBe(0);
      expect(await values(id)).toMatchObject({
        missOutcome: "let_off",
        state: "late_back",
        letOffReason: "Car broke down",
        letOffBy: admin.id,
      });
      const mine = (await invoke(
        "misses.mine",
        { object: BOOKING, personId: who },
        tool(plus(starts, DAY)),
      )) as { tooMany: { count: number } };
      expect(mine.tooMany.count).toBe(0);
      expect((await refusal(letOff(id, plus(starts, DAY)))).details).toMatchObject({
        rule: "miss_not_there",
      });
    });

    it("after the payment: the fee comes back as credit, once", async () => {
      const who = await person();
      await plan(who);
      const { id, starts } = await miss(who, 0);
      await sweep(starts);
      await rawSql.run(
        "UPDATE core_pending_charge SET state = 'taken', settled_at = ? WHERE person_id = ?",
        starts,
        who,
      );
      await letOff(id, plus(starts, DAY));
      expect(await credit(who)).toBe(1000);
      await refusal(letOff(id, plus(starts, DAY)));
      expect(await credit(who)).toBe(1000);
    });

    it("with no payment coming: the order they were to pay is cancelled", async () => {
      const who = await person();
      const { id, starts } = await miss(who, 0);
      await sweep(starts);
      const [charge] = await charges(who);
      expect(charge?.state).toBe("ordered");
      await letOff(id, plus(starts, DAY));
      const order = await rawSql.first<{ state: string }>(
        "SELECT state FROM core_order WHERE id = ?",
        charge?.order_id as string,
      );
      expect(order?.state).toBe("cancelled");
      expect(await credit(who)).toBe(0);
    });

    it("before it was settled: nothing is ever charged", async () => {
      const who = await person();
      const { id, starts } = await miss(who, 0);
      await letOff(id, plus(starts, -30 * MINUTE));
      await sweep(starts);
      expect(await charges(who)).toEqual([]);
      expect((await values(id)).missOutcome).toBe("let_off");
    });

    it("is a person's act: not an AI's, and nobody writes what it came to by hand", async () => {
      const who = await person();
      const { id, starts } = await miss(who, 0);
      await sweep(starts);
      const ai = await refusal(
        invoke("misses.letOff", { object: BOOKING, id, reason: "No" }, tool(starts, "assistant")),
      );
      expect(ai.details).toMatchObject({ rule: "let_off_person" });
      const hand = await refusal(
        invoke(
          "record.update",
          { object: BOOKING, id, values: { missOutcome: "none" } },
          tool(starts),
        ),
      );
      expect(hand.details).toMatchObject({ rule: "cancel_rule_host_only" });
    });
  });

  describe("too many", () => {
    beforeEach(() => setting({ most: 3 }));

    async function three(who: string) {
      const made = [];
      for (const days of [0, 1, 2]) {
        const one = await miss(who, days);
        await sweep(one.starts);
        made.push(one);
      }
      return made as { id: string; starts: string }[];
    }

    it("three stop booking ahead, say until when, and lift by themselves", async () => {
      const who = await person();
      const made = await three(who);
      const last = made[2]?.starts as string;
      const may = await personMay(db.query, who, last);
      expect(may).toMatchObject({ book: false, comeIn: true });
      // Thursday 4 February, and seven days: midnight as Thursday 11 begins.
      expect(may.bookFrom).toBe("2027-02-10T13:00:00.000Z");
      await setting({ most: 3 });
      expect(await heldWordsNow(db.query, may, last, { why: true })).toMatch(
        /^3 missed in 30 days\. .*You can book ahead again on Thu 11 Feb\.$/,
      );
      const ahead = await klass(plus(last, 3 * DAY));
      expect((await refusal(book(ahead, who, plus(last, MINUTE)))).details).toMatchObject({
        rule: "person_on_hold",
      });
      // A free place on the day itself, where the business lets them.
      const today = await klass(plus(last, 2 * 60 * MINUTE));
      await book(today, who, plus(last, MINUTE));
      await setting({ most: 3, sameDay: false });
      const again = await klass(plus(last, 3 * 60 * MINUTE));
      await refusal(book(again, who, plus(last, MINUTE)));
      // Over on its minute with nothing run.
      expect((await personMay(db.query, who, may.bookFrom as string)).book).toBe(true);
      await book(await klass("2027-02-12T06:00:00.000Z"), who, "2027-02-10T13:00:00.000Z");
    });

    it("letting one off ends it, and the two behind it still count", async () => {
      const who = await person();
      const made = await three(who);
      const last = made[2]?.starts as string;
      expect(await letOff(made[0]?.id as string, plus(last, MINUTE))).toMatchObject({
        lifted: true,
      });
      expect((await personMay(db.query, who, plus(last, 2 * MINUTE))).book).toBe(true);
      const fourth = await miss(who, 3);
      await sweep(fourth.starts);
      expect((await personMay(db.query, who, fourth.starts)).book).toBe(false);
    });

    it("the count starts afresh after a stop", async () => {
      const who = await person();
      await three(who);
      const fourth = await miss(who, 12);
      await sweep(fourth.starts);
      expect((await personMay(db.query, who, fourth.starts)).book).toBe(true);
    });

    it("cancels what they have booked in that time, where the business says so", async () => {
      await setting({ most: 3, cancels: true });
      const who = await person();
      const soon = await book(await klass(plus(CLASS_AT, 5 * DAY)), who);
      const later = await book(await klass(plus(CLASS_AT, 20 * DAY)), who);
      await three(who);
      expect((await values(soon)).state).toBe("called_off");
      expect((await values(later)).state).toBe("booked");
    });
  });
});

describe("what never counts", () => {
  beforeEach(() => setting({ lateFee: 10, freeCount: 0, most: 3 }));

  it("a place from the waitlist that came up two hours before", async () => {
    const [a, b] = [await person(), await person()];
    const k = await klass(CLASS_AT, { places: 1 });
    await book(k, a);
    const id = (
      (await fixtures.invoke(
        "fixture.missMake",
        { values: { klass: k, person: b, state: "waiting" } },
        at(NOW),
      )) as { id: string }
    ).id;
    await rawSql.run(
      `UPDATE x_${ext}_booking SET state = 'cancelled' WHERE klass = ? AND person = ?`,
      k,
      a,
    );
    await rawSql.run("UPDATE core_capacity SET taken = 0 WHERE record_id = ?", k);
    const came = plus(CLASS_AT, -120 * MINUTE);
    await fixtures.invoke(
      "fixture.missMove",
      { id, by: "host", values: { state: "booked", promotedAt: came } },
      at(came),
    );
    const late = plus(CLASS_AT, -60 * MINUTE);
    expect(await preview(id, late)).toMatchObject({ cost: "nothing_counted", why: "waitlist" });
    expect(await cancel(id, late)).toBe("late");
    // Settled on the next minute, not when the class starts.
    await sweep(plus(late, MINUTE));
    expect(await values(id)).toMatchObject({
      missOutcome: "none",
      missWhy: "waitlist",
      state: "late_back",
    });
    expect(await charges(b)).toEqual([]);
    expect(await used(b)).toBe(0);
  });

  it("a full class whose place someone else took: only the place that was taken", async () => {
    const [a, b, c] = [await person(), await person(), await person()];
    const k = await klass(CLASS_AT, { places: 2 });
    const [one, two] = [await book(k, a), await book(k, b)];
    await cancel(one, plus(CLASS_AT, -90 * MINUTE));
    await cancel(two, plus(CLASS_AT, -60 * MINUTE));
    await book(k, c, plus(CLASS_AT, -30 * MINUTE));
    await sweep(CLASS_AT);
    expect(await values(one)).toMatchObject({ missOutcome: "none", missWhy: "taken" });
    expect(await values(two)).toMatchObject({ missOutcome: "fee" });
  });

  it("a class whose time the business changed after they booked", async () => {
    const who = await person();
    const k = await klass(CLASS_AT);
    const id = await book(k, who);
    const moved = plus(CLASS_AT, 60 * MINUTE);
    await invoke(
      "record.update",
      { object: KLASS, id: k, values: { startsAt: moved, endsAt: plus(moved, 60 * MINUTE) } },
      at(NOW),
    );
    await cancel(id, plus(moved, -60 * MINUTE));
    await sweep(plus(moved, -59 * MINUTE));
    expect(await values(id)).toMatchObject({ missOutcome: "none", missWhy: "changed" });
  });

  it("an Undo: they booked the same class again", async () => {
    const who = await person();
    const k = await klass(CLASS_AT);
    const id = await book(k, who);
    const late = plus(CLASS_AT, -60 * MINUTE);
    await cancel(id, late);
    await book(k, who, plus(late, MINUTE));
    await sweep(CLASS_AT);
    expect(await values(id)).toMatchObject({ missOutcome: "none", missWhy: "rebooked" });
    expect(await used(who)).toBe(1);
  });

  it("a class the business cancels after a late cancel", async () => {
    const who = await person();
    await plan(who);
    const id = await book(await klass(CLASS_AT), who);
    await cancel(id, plus(CLASS_AT, -60 * MINUTE));
    await to(id, "called_off", plus(CLASS_AT, -30 * MINUTE), "host");
    await sweep(CLASS_AT);
    expect(await charges(who)).toEqual([]);
    expect(await used(who)).toBe(0);
  });
});
