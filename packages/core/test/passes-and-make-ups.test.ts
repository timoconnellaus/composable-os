// Stage 182 (ADRs 2420 to 2424), in the host, with a fixture extension shaped like Bookings and
// Memberships: classes of a type, one to ones, a pass that says when its days start, a make-up, and
// the business's settings for it.
//
// What is checked: a pass started at the first visit counts its days from that day, at any time of
// day and across a change of clocks; at the first booking; by staff; what a waiting pass pays for; one
// that must start within so long; two uses of one allowance; "can't come" too late gives nothing and
// in time gives a make-up, in place of the class; the most, two at once too; by when; what a make-up
// pays for, for whom, and how soon before; the class back once a make-up is given; what is said
// when a pass does not cover something; the first day a buyer picks, and whole days on what is bought.
import type { ExtensionManifest } from "@composable-os/sdk";
import { validateManifest } from "@composable-os/sdk";
import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import { z } from "zod";
import { startAtDoor } from "../src/allowance/visits.ts";
import { getObject } from "../src/fields/index.ts";
import type { ObjectDefinition } from "../src/fields/types.ts";
import {
  type ActingUser,
  coreRegistry,
  createInvoker,
  createRegistry,
  defineOperation,
  memoryEventSink,
  OperationError,
} from "../src/index.ts";
import { updateRecordAsHost } from "../src/operations/record.ts";
import { createRecord } from "../src/operations/record-create.ts";
import { rawSql } from "./database.ts";
import { extId, manifest, reconcile } from "./extension-helpers.ts";
import { context, createUser, unique } from "./helpers.ts";
import { type Buyer, CURRENCY, createBuyer, outside, run } from "./order-fixtures.ts";
import { paymentsDouble } from "./payments-double.ts";

const ext = extId("psm");
const KIND = `${ext}.kind`;
const KLASS = `${ext}.klass`;
const PASSTYPE = `${ext}.passtype`;
const PASS = `${ext}.pass`;
const MAKEUP = `${ext}.makeup`;
const TERM = `${ext}.term`;
const VISIT = `${ext}.visit`;
const SESSION = `${ext}.session`;
const SYDNEY = "Australia/Sydney";

const STARTS = ["bought", "booking", "visit", "staff"].map((value) => ({ value, label: value }));
const options = (...values: string[]) => values.map((value) => ({ value, label: value }));

const { invoke } = createInvoker(
  createRegistry([
    ...coreRegistry.list(),
    // As the host, or a pack's own tool only a person may call, writes a pass.
    defineOperation({
      name: "test.create",
      description: "Makes a record as the host.",
      input: z.object({ object: z.string(), values: z.record(z.string(), z.unknown()) }),
      output: z.object({ id: z.string() }),
      permission: "records:write",
      risk: "write",
      async handler(input, ctx) {
        const object = getObject(input.object) as ObjectDefinition;
        return { id: await createRecord(ctx, object, input.values, { by: "host" }) };
      },
    }),
    defineOperation({
      name: "test.update",
      description: "Changes a record as the host.",
      input: z.object({
        object: z.string(),
        id: z.string(),
        values: z.record(z.string(), z.unknown()),
      }),
      output: z.object({}),
      permission: "records:write",
      risk: "write",
      async handler(input, ctx) {
        await updateRecordAsHost(ctx, input.object, input.id, input.values);
        return {};
      },
    }),
    defineOperation({
      name: "test.door",
      description: "Lets someone in with nothing booked.",
      input: z.object({ personId: z.string() }),
      output: z.object({}),
      permission: "records:write",
      risk: "write",
      async handler(input, ctx) {
        await startAtDoor(ctx, input.personId);
        return {};
      },
    }),
  ]),
);

function fixture(id: string): ExtensionManifest {
  return manifest(id, {
    settings: {
      makeUps: { type: "select", label: "Make-ups", options: options("off", "all", "chosen") },
      notice: { type: "number", label: "Notice" },
      most: { type: "number", label: "Most" },
      over: { type: "select", label: "Over", options: options("at_once", "month", "term") },
      useBy: {
        type: "select",
        label: "Use by",
        options: options("next_month", "term", "days", "never"),
      },
      useByDays: { type: "number", label: "Days" },
      withinHours: { type: "number", label: "Within" },
    },
    objects: {
      kind: {
        label: "Class type",
        plural: "Class types",
        titleField: "name",
        fields: {
          name: { type: "text", label: "Name", required: true },
          makeUps: { type: "boolean", label: "Make-ups" },
          also: { type: "relation", label: "Also in", to: `${id}.kind`, many: true },
        },
      },
      klass: {
        label: "Class",
        plural: "Classes",
        titleField: "name",
        fields: {
          name: { type: "text", label: "Name", required: true },
          startsAt: { type: "datetime", label: "Starts" },
          kind: { type: "relation", label: "Kind", to: `${id}.kind` },
        },
      },
      term: {
        label: "Term",
        plural: "Terms",
        titleField: "name",
        fields: {
          name: { type: "text", label: "Name", required: true },
          from: { type: "date", label: "From" },
          until: { type: "date", label: "Until" },
        },
      },
      passtype: {
        label: "Pass type",
        plural: "Pass types",
        titleField: "name",
        fields: {
          name: { type: "text", label: "Name", required: true },
          price: { type: "currency", label: "Price", currency: CURRENCY },
          uses: { type: "number", label: "Uses" },
          days: { type: "number", label: "Days" },
          starts: { type: "select", label: "Starts", options: STARTS },
          startWithin: { type: "number", label: "Start within" },
          firstDay: { type: "number", label: "First day ahead" },
          kinds: { type: "relation", label: "Kinds", to: `${id}.kind`, many: true },
          state: { type: "select", label: "State", options: options("on_sale", "off") },
          agesFrom: { type: "number", step: 1, label: "From age" },
          agesTo: { type: "number", step: 1, label: "To age" },
          agesIn: { type: "select", label: "In", options: options("years", "months") },
        },
        ages: { from: "agesFrom", to: "agesTo", in: "agesIn" },
        public: {
          read: ["name", "price", "uses", "days", "starts", "firstDay"],
          when: { field: "state", in: ["on_sale"] },
        },
        sellable: {
          price: "price",
          grants: {
            object: "pass",
            set: {
              name: "item.name",
              person: "order.person",
              uses: "item.uses",
              days: "item.days",
              starts: "item.starts",
              kinds: "item.kinds",
            },
            void: "void",
            valid: {
              from: "from",
              until: "until",
              days: "item.days",
              starts: "item.starts",
              startWithin: "item.startWithin",
              firstDay: "item.firstDay",
            },
          },
        },
      },
      pass: {
        label: "Pass",
        plural: "Passes",
        titleField: "name",
        fields: {
          name: { type: "text", label: "Name" },
          person: { type: "relation", label: "Person", to: "person", readOnly: true },
          uses: { type: "number", label: "Uses", readOnly: true },
          per: { type: "select", label: "Per", options: options("total", "week"), readOnly: true },
          kinds: { type: "relation", label: "Kinds", to: `${id}.kind`, many: true, readOnly: true },
          starts: { type: "select", label: "Starts", options: STARTS, readOnly: true },
          days: { type: "number", label: "Days", readOnly: true },
          sessionUses: { type: "number", label: "A one to one takes", readOnly: true },
          makeUps: { type: "boolean", label: "Can be made up" },
          from: { type: "datetime", label: "From", readOnly: true },
          until: { type: "datetime", label: "Until", readOnly: true },
          state: { type: "select", label: "State", options: options("active", "void") },
        },
        states: {
          field: "state",
          initial: "active",
          moves: [{ from: "active", to: "void", by: ["staff", "host"], final: true }],
        },
        customer: { field: "person", read: ["name", "uses", "from", "until"], write: [] },
        allowance: {
          holds: {
            person: "person",
            uses: "uses",
            per: { field: "per" },
            from: "from",
            until: "until",
            live: ["active"],
            emptyIsUnlimited: true,
            starts: { on: "starts", days: "days" },
            windows: { makeUps: "makeUps" },
            spendsOn: [
              { object: "visit", when: [{ field: "kind", in: "kinds" }] },
              { object: "session", takes: "sessionUses" },
            ],
          },
        },
      },
      makeup: {
        label: "Make-up",
        plural: "Make-ups",
        titleField: "name",
        fields: {
          name: { type: "text", label: "Name" },
          person: { type: "relation", label: "Person", to: "person", readOnly: true },
          uses: { type: "number", label: "Uses", readOnly: true },
          until: { type: "datetime", label: "Until", readOnly: true },
          kinds: { type: "relation", label: "Kinds", to: `${id}.kind`, many: true, readOnly: true },
          within: { type: "number", label: "Within", readOnly: true },
          source: { type: "relation", label: "Missed", to: `${id}.visit`, readOnly: true },
          state: { type: "select", label: "State", options: options("ready", "off") },
        },
        states: {
          field: "state",
          initial: "ready",
          moves: [{ from: "ready", to: "off", by: ["staff"], final: true }],
        },
        customer: { field: "person", read: ["name", "until"], write: [] },
        allowance: {
          holds: {
            person: "person",
            uses: "uses",
            per: "total",
            until: "until",
            within: "within",
            live: ["ready"],
            spendsOn: { object: "visit", when: [{ field: "kind", in: "kinds", empty: "none" }] },
          },
        },
      },
      session: {
        label: "One to one",
        plural: "One to ones",
        titleField: "name",
        fields: {
          name: { type: "text", label: "Name" },
          person: { type: "relation", label: "Person", to: "person" },
          startsAt: { type: "datetime", label: "Starts" },
          holder: { type: "text", label: "Paid by" },
          state: { type: "select", label: "State", options: options("booked", "cancelled") },
        },
        states: {
          field: "state",
          initial: "booked",
          moves: [{ from: "booked", to: "cancelled", by: ["staff"], final: true }],
        },
        allowance: {
          spends: {
            person: "person",
            holder: "holder",
            spendIn: ["booked"],
            returnIn: ["cancelled"],
            at: "startsAt",
          },
        },
      },
      visit: {
        label: "Visit",
        plural: "Visits",
        titleField: "name",
        fields: {
          name: { type: "text", label: "Name" },
          person: { type: "relation", label: "Person", to: "person" },
          klass: { type: "relation", label: "Class", to: `${id}.klass` },
          holder: { type: "text", label: "Paid by" },
          kind: { type: "relation", label: "Kind", to: `${id}.kind`, readOnly: true },
          state: {
            type: "select",
            label: "State",
            options: options("booked", "attended", "late", "missed", "cancelled", "ours"),
          },
        },
        states: {
          field: "state",
          initial: "booked",
          moves: [
            { from: "booked", to: "cancelled", by: ["staff"] },
            { from: "booked", to: "late", by: ["staff"] },
            { from: "booked", to: "missed", by: ["staff"] },
            { from: ["booked", "cancelled"], to: "ours", by: ["staff"], final: true },
            { from: "booked", to: "attended", by: ["staff"] },
          ],
        },
        allowance: {
          spends: {
            person: "person",
            holder: "holder",
            spendIn: ["booked"],
            returnIn: ["cancelled", "ours"],
            at: "klass.startsAt",
            copy: { kind: "klass.kind" },
            came: ["attended"],
            makeUp: {
              object: "makeup",
              source: "source",
              kinds: "kinds",
              within: { field: "within", setting: "withinHours" },
              in: ["cancelled", "late"],
              kind: "klass.kind",
              also: "also",
              on: { setting: "makeUps", field: "makeUps" },
              notice: "notice",
              most: { setting: "most", over: "over" },
              useBy: { setting: "useBy", days: "useByDays" },
              terms: { object: "term", from: "from", until: "until" },
              held: "makeUps",
            },
          },
        },
      },
    },
  });
}

let admin: ActingUser;
let spin: string;
let yoga: string;
let events: ReturnType<typeof memoryEventSink>;
const payments = paymentsDouble(() => events);
const at = (now?: string) => context(admin, now ? { clock: () => new Date(now) } : {});

type Row = Record<string, unknown>;
async function create(object: string, values: Row, now?: string) {
  return (await invoke("record.create", { object, values }, at(now))).id as string;
}
const get = async (object: string, id: string) =>
  (await invoke("record.get", { object, id }, at())).values as Row;
const move = (id: string, state: string, now?: string, object = VISIT) =>
  invoke("record.update", { object, id, values: { state } }, at(now));
const person = async () =>
  (await invoke("person.create", { displayName: unique("Member") }, at())).id as string;
const klass = (startsAt: string, kind = spin) =>
  create(KLASS, { name: unique("Class"), startsAt, kind });
const pass = async (who: string, values: Row = {}, now?: string) =>
  (
    await invoke(
      "test.create",
      { object: PASS, values: { name: unique("Pass"), person: who, per: "total", ...values } },
      at(now),
    )
  ).id as string;
const book = async (who: string, startsAt: string, more: Row = {}, now?: string, kind = spin) =>
  create(
    VISIT,
    { name: unique("Visit"), person: who, klass: await klass(startsAt, kind), ...more },
    now,
  );
async function refused(work: Promise<unknown>) {
  const error = await work.then(
    () => null,
    (e: unknown) => e,
  );
  expect(error).toBeInstanceOf(OperationError);
  const { message, details } = error as OperationError;
  return { message, ...((details ?? {}) as Row) } as Row & { message: string };
}
async function settings(value: Row) {
  await rawSql.run(
    "INSERT INTO core_extension_settings (extension_id, value, updated_at, updated_by) VALUES (?, ?, ?, ?) ON CONFLICT (extension_id) DO UPDATE SET value = excluded.value",
    ext,
    JSON.stringify(value),
    new Date().toISOString(),
    admin.id,
  );
}
const makeUpsOf = async (who: string) =>
  (
    await rawSql.all<{ record_id: string }>(
      "SELECT record_id FROM core_allowance WHERE object_type = ? AND person_id = ? ORDER BY valid_until, record_id",
      MAKEUP,
      who,
    )
  ).map((r) => r.record_id);
const used = async (holder: string) =>
  Number(
    (
      await rawSql.first<{ n: string }>(
        "SELECT coalesce(sum(units), 0) AS n FROM core_allowance_use WHERE record_id = ? AND returned_at IS NULL",
        holder,
      )
    )?.n,
  );
const iso = (value: unknown) => new Date(String(value)).toISOString();

beforeAll(async () => {
  admin = await createUser("admin");
  const m = fixture(ext);
  expect(validateManifest(m).issues).toEqual([]);
  await reconcile(m);
  await invoke("settings.update", { timezone: SYDNEY }, at());
  await invoke(
    "order.settings.update",
    { currency: CURRENCY, returnOrigins: ["https://gym.example.com"] },
    at(),
  );
  await payments.connect(admin.id);
  spin = await create(KIND, { name: "Spin", makeUps: true });
  yoga = await create(KIND, { name: "Yoga" });
});
beforeEach(() => {
  events = memoryEventSink();
});

// Sydney's clocks go forward on Sunday 4 October 2026 and back on Sunday 4 April 2027.
describe("when a pass's days start (ADR 2420)", () => {
  it("at the first visit: 30 days from that day, at any time of day, across a change of clocks", async () => {
    // 11:40 pm on 20 September and 5:30 am on it: the same first day, and the same last one.
    for (const time of ["2026-09-20T13:40:00.000Z", "2026-09-19T19:30:00.000Z"]) {
      const who = await person();
      const bought = "2026-09-01T01:00:00.000Z";
      const id = await pass(
        who,
        { starts: "visit", days: 30, uses: 10, until: "2027-02-28T13:00:00.000Z" },
        bought,
      );
      const visit = await book(who, time, {}, bought);
      expect(await get(PASS, id)).toMatchObject({ from: null });
      await move(visit, "attended", time);
      const started = await get(PASS, id);
      // The whole of both days in Sydney: +10 before the change, +11 after it.
      expect(iso(started.from)).toBe("2026-09-19T14:00:00.000Z");
      expect(iso(started.until)).toBe("2026-10-19T12:59:59.999Z");
      // The last minute of the last day is paid for, the next day's first is not.
      await book(who, "2026-10-19T12:59:00.000Z", {}, time);
      expect(await refused(book(who, "2026-10-19T13:00:00.000Z", {}, time))).toMatchObject({
        reason: "ended",
      });
    }
  });

  it("at the first visit: what is booked before it must fit in the days it will have", async () => {
    const who = await person();
    const now = "2026-09-01T01:00:00.000Z";
    await pass(who, { starts: "visit", days: 7 }, now);
    await book(who, "2026-09-10T01:00:00.000Z", {}, now);
    await book(who, "2026-09-16T01:00:00.000Z", {}, now);
    expect(await refused(book(who, "2026-09-17T01:00:00.000Z", {}, now))).toMatchObject({
      reason: "past_days",
    });
    // Before the first one: it would start the days sooner, and leave the last outside them.
    expect(await refused(book(who, "2026-09-09T01:00:00.000Z", {}, now))).toMatchObject({
      reason: "past_days",
    });
  });

  it("at the first visit: what they missed or left holds no later class to its date", async () => {
    await settings({ makeUps: "chosen", notice: 240, most: 2, over: "at_once", useBy: "never" });
    const now = "2026-10-05T00:00:00.000Z";
    const [soon, later] = ["2026-10-05T05:00:00.000Z", "2026-12-20T05:00:00.000Z"];
    for (const state of ["late", "missed", "cancelled"]) {
      const who = await person();
      const id = await pass(who, { starts: "visit", days: 30, uses: 10 }, now);
      const first = await book(who, soon, {}, now);
      // While it is still to come, it does.
      expect(await refused(book(who, later, { holder: id }, now))).toMatchObject({
        reason: "past_days",
      });
      // Said late: too late for a make-up, but for the one cancelled in time.
      const when = state === "cancelled" ? now : "2026-10-05T04:00:00.000Z";
      await move(first, state, when);
      expect(await used(id), state).toBe(1);
      expect(await makeUpsOf(who)).toHaveLength(state === "cancelled" ? 1 : 0);
      await book(who, later, { holder: id }, now);
      expect(await get(PASS, id)).toMatchObject({ from: null });
    }
    await settings({});
  });

  it("at the first visit: a class put on another day takes its booking with it", async () => {
    const now = "2026-10-05T00:00:00.000Z";
    const who = await person();
    const id = await pass(who, { starts: "visit", days: 30, uses: 10 }, now);
    const moved = await klass("2026-10-06T00:00:00.000Z");
    await create(VISIT, { name: unique("Visit"), person: who, klass: moved }, now);
    await invoke(
      "record.update",
      { object: KLASS, id: moved, values: { startsAt: "2026-12-20T00:00:00.000Z" } },
      at(now),
    );
    expect(await used(id)).toBe(1);
  });

  it("at the first booking: that day, whenever the class is", async () => {
    const who = await person();
    const id = await pass(who, { starts: "booking", days: 14 }, "2026-09-01T01:00:00.000Z");
    const now = "2026-09-05T02:00:00.000Z";
    expect(await refused(book(who, "2026-09-19T02:00:00.000Z", {}, now))).toMatchObject({
      reason: "past_days",
    });
    expect((await get(PASS, id)).from).toBeNull();
    await book(who, "2026-09-10T02:00:00.000Z", {}, now);
    const started = await get(PASS, id);
    expect([iso(started.from), iso(started.until)]).toEqual([
      "2026-09-04T14:00:00.000Z",
      "2026-09-18T13:59:59.999Z",
    ]);
  });

  it("when staff say: it pays for nothing before, and says so", async () => {
    const who = await person();
    const now = "2026-09-01T01:00:00.000Z";
    const id = await pass(who, { starts: "staff", days: 21 }, now);
    const no = await refused(book(who, "2026-09-02T02:00:00.000Z", {}, now));
    expect(no).toMatchObject({ reason: "not_started" });
    await invoke(
      "test.update",
      {
        object: PASS,
        id,
        values: { from: "2026-08-31T14:00:00.000Z", until: "2026-09-21T14:00:00.000Z" },
      },
      at(now),
    );
    await book(who, "2026-09-02T02:00:00.000Z", {}, now);
    expect(await used(id)).toBe(1);
  });

  it("one that must start by a day is over after it; a started one is used before it", async () => {
    const who = await person();
    const startBy = "2026-09-30T14:00:00.000Z";
    const waiting = await pass(who, { starts: "booking", days: 14, until: startBy });
    const running = await pass(who, { until: "2027-08-01T00:00:00.000Z", uses: 5 });
    const now = "2026-09-05T02:00:00.000Z";
    await book(who, "2026-09-06T02:00:00.000Z", {}, now);
    expect([await used(running), await used(waiting)]).toEqual([1, 0]);
    // Named by the member, the waiting one pays; after its last day to start, it can't.
    expect(
      await refused(
        book(who, "2026-10-02T02:00:00.000Z", { holder: waiting }, "2026-10-01T02:00:00.000Z"),
      ),
    ).toMatchObject({ reason: "ended" });
    await book(who, "2026-09-07T02:00:00.000Z", { holder: waiting }, now);
    expect(await used(waiting)).toBe(1);
  });

  it("a walk in with nothing booked starts it, and never while something else of theirs runs", async () => {
    const who = await person();
    const id = await pass(who, { starts: "visit", days: 1 });
    const now = "2026-09-05T02:00:00.000Z";
    await invoke("test.door", { personId: who }, at(now));
    const started = await get(PASS, id);
    expect([iso(started.from), iso(started.until)]).toEqual([
      "2026-09-04T14:00:00.000Z",
      "2026-09-05T13:59:59.999Z",
    ]);
    const second = await pass(who, { starts: "visit", days: 7 });
    await invoke("test.door", { personId: who }, at(now));
    expect((await get(PASS, second)).from).toBeNull();
  });
});

describe("two uses of one allowance (ADR 2421)", () => {
  it("two a week is two classes, or one one to one, never both", async () => {
    const terms = { uses: 2, per: "week", sessionUses: 2 };
    const session = (who: string) =>
      create(SESSION, { name: "S", person: who, startsAt: "2026-09-10T02:00:00.000Z" });
    const first = await person();
    const theirs = await pass(first, terms);
    const taken = await session(first);
    expect(await used(theirs)).toBe(2);
    expect(await refused(book(first, "2026-09-11T02:00:00.000Z"))).toMatchObject({
      reason: "no_uses_left",
    });
    await move(taken, "cancelled", undefined, SESSION);
    expect(await used(theirs)).toBe(0);
    const second = await person();
    await pass(second, terms);
    await book(second, "2026-09-11T02:00:00.000Z");
    expect(await refused(session(second))).toMatchObject({ reason: "no_uses_left" });
    await book(second, "2026-09-12T02:00:00.000Z");
  });
});

const ON = { makeUps: "chosen", notice: 240, most: 2, over: "at_once", useBy: "next_month" };
const NOW = "2026-09-10T00:00:00.000Z";
const hours = (n: number, from = NOW) => new Date(Date.parse(from) + n * 3_600_000).toISOString();
const weekly = (who: string, more: Row = {}) => pass(who, { uses: 3, per: "week", ...more });

describe("make-ups (ADR 2422)", () => {
  it("3 hours before gives none, 5 hours before gives one; both free the place", async () => {
    await settings(ON);
    const who = await person();
    const plan = await weekly(who);
    const late = await book(who, hours(3), {}, NOW);
    expect(
      await invoke("allowance.makeUp", { object: VISIT, id: late, to: "late" }, at(NOW)),
    ).toMatchObject({ gives: false, why: "too_late", notice: 240 });
    await move(late, "late", NOW);
    expect(await makeUpsOf(who)).toEqual([]);
    const early = await book(who, hours(5), {}, NOW);
    expect(
      await invoke("allowance.makeUp", { object: VISIT, id: early, to: "cancelled" }, at(NOW)),
    ).toMatchObject({ gives: true, id: null, until: "2026-10-31T12:59:59.999Z" });
    await move(early, "cancelled", NOW);
    const [id] = await makeUpsOf(who);
    expect(await get(MAKEUP, id as string)).toMatchObject({
      person: who,
      uses: 1,
      source: early,
      kinds: [spin],
    });
    // In place of the class: the plan's use stays spent.
    expect(await used(plan)).toBe(2);
    expect(await invoke("allowance.makeUp", { object: VISIT, id: early }, at(NOW))).toMatchObject({
      gives: true,
      id,
    });
  });

  it("the third is refused when two is the most, two at once too", async () => {
    await settings(ON);
    const who = await person();
    const plan = await weekly(who, { uses: 5 });
    const ids = [];
    for (const n of [5, 6, 7]) ids.push(await book(who, hours(n), {}, NOW));
    await move(ids[0] as string, "cancelled", NOW);
    const both = await Promise.allSettled([
      move(ids[1] as string, "cancelled", NOW),
      move(ids[2] as string, "cancelled", NOW),
    ]);
    // The one that lost the race is refused whole, and asked again gets its class back.
    for (const [n, result] of both.entries()) {
      if (result.status === "rejected") await move(ids[n + 1] as string, "cancelled", NOW);
    }
    expect(await makeUpsOf(who)).toHaveLength(2);
    expect(await used(plan)).toBe(2);
    const next = await book(who, hours(8), {}, NOW);
    expect(
      await invoke("allowance.makeUp", { object: VISIT, id: next, to: "cancelled" }, at(NOW)),
    ).toMatchObject({ gives: false, why: "most", most: 2, over: "at_once" });
  });

  it("one staff give by hand takes nobody's place in the most", async () => {
    await settings(ON);
    const who = await person();
    await weekly(who);
    for (const name of ["One", "Two"]) {
      const values = { name, person: who, uses: 1, kinds: [spin] };
      await invoke("test.create", { object: MAKEUP, values }, at(NOW));
    }
    await move(await book(who, hours(5), {}, NOW), "cancelled", NOW);
    expect(await makeUpsOf(who)).toHaveLength(3);
  });

  it("one that paid is judged by its own notice, whatever the state does for a pass", async () => {
    await settings(ON);
    const who = await person();
    await weekly(who, { uses: 1 });
    await move(await book(who, hours(5), {}, NOW), "cancelled", NOW);
    const [holder] = (await makeUpsOf(who)) as [string];
    // Late for the pass, in time for a make-up: theirs again.
    const early = await book(who, hours(6), { holder }, NOW);
    expect(
      await invoke("allowance.makeUp", { object: VISIT, id: early, to: "late" }, at(NOW)),
    ).toMatchObject({ gives: false, own: true, why: "back" });
    await move(early, "late", NOW);
    expect(await used(holder)).toBe(0);
    expect(await invoke("allowance.makeUp", { object: VISIT, id: early }, at(NOW))).toMatchObject({
      own: true,
      why: "back",
    });
    // In time for the pass, too late for a make-up: used.
    const near = await book(who, hours(3), { holder }, NOW);
    expect(
      await invoke("allowance.makeUp", { object: VISIT, id: near, to: "cancelled" }, at(NOW)),
    ).toMatchObject({ gives: false, own: true, why: "too_late", notice: 240 });
    await move(near, "cancelled", NOW);
    expect(await used(holder)).toBe(1);
    expect(await makeUpsOf(who)).toEqual([holder]);
  });

  it("only where the business gives them, and never for what cost no class", async () => {
    await settings(ON);
    const cases: [Row, string, string][] = [
      [{ uses: 3, per: "week" }, yoga, "off"],
      [{ uses: null }, spin, "nothing"],
      [{ uses: 3, per: "week", makeUps: false }, spin, "off"],
      // Ten good for a year: the class itself goes back, and lasts longer.
      [{ uses: 10, until: "2027-09-01T00:00:00.000Z" }, spin, "back"],
    ];
    for (const [terms, kind, why] of cases) {
      const who = await person();
      const plan = await pass(who, terms);
      const id = await book(who, hours(5), {}, NOW, kind);
      expect(
        await invoke("allowance.makeUp", { object: VISIT, id, to: "cancelled" }, at(NOW)),
      ).toMatchObject({ gives: false, why });
      await move(id, "cancelled", NOW);
      expect(await makeUpsOf(who)).toEqual([]);
      expect(await used(plan)).toBe(0);
    }
    await settings({ ...ON, makeUps: "off" });
    const who = await person();
    await weekly(who);
    await move(await book(who, hours(5), {}, NOW), "cancelled", NOW);
    expect(await makeUpsOf(who)).toEqual([]);
  });

  it("use by: after so many days, the term's last day, never; and next month between terms", async () => {
    await create(TERM, { name: "Term 3", from: "2026-07-20", until: "2026-09-25" });
    const wanted: [Row, string | null][] = [
      [{ useBy: "days", useByDays: 14 }, "2026-09-24T13:59:59.999Z"],
      [{ useBy: "term" }, "2026-09-25T13:59:59.999Z"],
      [{ useBy: "never" }, null],
    ];
    for (const [setting, until] of wanted) {
      await settings({ ...ON, ...setting });
      const who = await person();
      await weekly(who);
      await move(await book(who, hours(5), {}, NOW), "cancelled", NOW);
      const [id] = await makeUpsOf(who);
      const value = (await get(MAKEUP, id as string)).until;
      expect(value ? iso(value) : null).toBe(until);
    }
    await settings({ ...ON, useBy: "term" });
    const who = await person();
    await weekly(who);
    const between = "2026-09-28T00:00:00.000Z";
    await move(await book(who, hours(5, between), {}, between), "cancelled", between);
    const [id] = await makeUpsOf(who);
    expect(iso((await get(MAKEUP, id as string)).until)).toBe("2026-10-31T12:59:59.999Z");
  });

  it("pays for the same class type, for the same person, in time, once", async () => {
    await settings({ ...ON, withinHours: 24 });
    const who = await person();
    await weekly(who, { uses: 1 });
    await move(await book(who, hours(5), {}, NOW), "cancelled", NOW);
    const [holder] = (await makeUpsOf(who)) as [string];
    const other = await person();
    expect(await refused(book(other, hours(6), { holder }, NOW))).toMatchObject({
      reason: "not_theirs",
    });
    expect(await refused(book(who, hours(6), { holder }, NOW, yoga))).toMatchObject({
      reason: "not_covered",
    });
    // It takes a class only within so many hours of it.
    expect(await refused(book(who, hours(30), { holder }, NOW))).toMatchObject({
      reason: "too_early",
    });
    const taken = await book(who, hours(6), { holder }, NOW);
    expect(await used(holder)).toBe(1);
    // Can't come to that either, and says so in time: the same make-up back, never a second.
    await move(taken, "cancelled", NOW);
    expect(await used(holder)).toBe(0);
    expect(await makeUpsOf(who)).toEqual([holder]);
    const late = await book(who, hours(3), { holder }, NOW);
    await move(late, "late", NOW);
    expect(await used(holder)).toBe(1);
  });

  it("the class never goes back beside the make-up given for it", async () => {
    await settings(ON);
    const who = await person();
    const plan = await weekly(who);
    const id = await book(who, hours(5), {}, NOW);
    await move(id, "cancelled", NOW);
    await move(id, "ours", NOW);
    expect(await used(plan)).toBe(1);
    expect(await makeUpsOf(who)).toHaveLength(1);
  });
});

describe("what a pass covers (ADR 2423)", () => {
  it("a pass for one class type never pays for another, and the refusal names what does", async () => {
    const name = unique("All yoga");
    await create(PASSTYPE, { name, price: 20, uses: 5, kinds: [yoga], state: "on_sale" });
    await create(PASSTYPE, { name: unique("Old"), uses: 5, kinds: [yoga], state: "off" });
    const who = await person();
    const id = await pass(who, { name: "Spin ten", uses: 10, kinds: [spin] });
    for (const more of [{}, { holder: id }]) {
      const no = await refused(book(who, hours(5), more, NOW, yoga));
      expect(no).toMatchObject({ reason: "not_covered", title: "Spin ten", covers: [name] });
      expect(no.message).toContain(name);
    }
    expect(await used(id)).toBe(0);
  });

  it("names nothing this person could not buy by age", async () => {
    const barre = await create(KIND, { name: "Barre" });
    const [kids, adults] = [unique("Kids barre"), unique("Barre ten")];
    const on = { price: 20, uses: 5, kinds: [barre], state: "on_sale", agesIn: "years" };
    await create(PASSTYPE, { name: kids, ...on, agesFrom: 5, agesTo: 12 });
    await create(PASSTYPE, { name: adults, ...on, agesFrom: 16 });
    const named = async (born: string | null) => {
      const who = await person();
      if (born) {
        await invoke("person.birthDate.set", { personId: who, birthDate: born }, at());
      }
      await pass(who, { name: "Spin ten", uses: 10, kinds: [spin] });
      return (await refused(book(who, hours(5), {}, NOW, barre))).covers;
    };
    expect(await named("1990-03-02")).toEqual([adults]);
    expect(await named("2018-03-02")).toEqual([kids]);
    // Nobody's age is guessed: one with an oldest age may be the children's.
    expect(await named(null)).toEqual([adults]);
  });
});

describe("a pass that is bought (grants.valid, ADR 2420)", () => {
  const buy = async (buyer: Buyer, id: string, more: Row = {}) => {
    const as = outside(buyer.principal, { integrations: payments.runtime, events });
    const order = await run<{ id: string }>(
      "order.start",
      { lines: [{ object: PASSTYPE, id, quantity: 1, ...more }], pay: "full" },
      as,
    );
    await run("order.checkout", { id: order.id, returnUrl: "https://gym.example.com/a" }, as);
    await payments.providerPays(order.id);
    const row = await rawSql.first<{ record_id: string }>(
      "SELECT record_id FROM core_order_grant WHERE order_id = ?",
      order.id,
    );
    return get(PASS, row?.record_id as string);
  };
  const local = (at: Date | string) =>
    new Intl.DateTimeFormat("sv-SE", {
      timeZone: SYDNEY,
      dateStyle: "short",
      timeStyle: "short",
    }).format(new Date(at));
  const dayIn = (n: number) => local(new Date(Date.now() + n * 86_400_000)).slice(0, 10);

  it("three days in a row from the day picked, midnight to midnight; no further ahead than allowed", async () => {
    const type = await create(PASSTYPE, {
      name: unique("Three days"),
      price: 30,
      days: 3,
      starts: "bought",
      firstDay: 30,
      state: "on_sale",
    });
    const buyer = await createBuyer(admin, "days");
    const picked = await buy(buyer, type, { firstDay: dayIn(10) });
    expect(local(iso(picked.from))).toBe(`${dayIn(10)} 00:00`);
    expect(local(iso(picked.until))).toBe(`${dayIn(12)} 23:59`);
    const today = await buy(buyer, type);
    expect(local(iso(today.from))).toBe(`${dayIn(0)} 00:00`);
    for (const firstDay of [dayIn(-1), dayIn(31)]) {
      expect(await refused(buy(buyer, type, { firstDay }))).toMatchObject({ rule: "first_day" });
    }
  });

  it("one that waits is given its last day to start; one with nothing set stays as it was", async () => {
    const buyer = await createBuyer(admin, "waits");
    const sold = { price: 30, days: 21, uses: 4, state: "on_sale" };
    const waits = await create(PASSTYPE, {
      ...sold,
      name: unique("Waits"),
      starts: "staff",
      startWithin: 6,
    });
    const waiting = await buy(buyer, waits);
    expect(waiting.from).toBeNull();
    expect(local(iso(waiting.until)).slice(11)).toBe("23:59");
    const months = Date.parse(iso(waiting.until)) - Date.now();
    expect(months).toBeGreaterThan(180 * 86_400_000);
    expect(months).toBeLessThan(186 * 86_400_000);
    // A first day can't be picked for it.
    expect(await refused(buy(buyer, waits, { firstDay: dayIn(1) }))).toMatchObject({
      rule: "first_day",
    });
    const before = Date.now();
    const plain = await buy(buyer, await create(PASSTYPE, { ...sold, name: unique("Plain") }));
    expect(Date.parse(iso(plain.from))).toBeGreaterThanOrEqual(before - 1000);
    expect(local(iso(plain.until)).slice(11)).toBe(local(iso(plain.from)).slice(11));
  });
});
