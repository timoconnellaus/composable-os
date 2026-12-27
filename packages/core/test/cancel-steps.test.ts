// Stage 174 (ADRs 2340 and 2342), on a fixture service and session booked by one person: a cancel
// that costs more the later it is. Free, then a share of the price, then a set amount, then only
// moving, then the session, each to the minute; a cut-off at a clock time the day before, across a
// clock change; and a session for two that names who comes too. The shipped Bookings pack:
// apps/runner/test/bookings-one-to-one-extras.test.ts. Every clock is injected.
import { cancelRuleFields, validateManifest } from "@composable-os/sdk";
import { beforeAll, describe, expect, it } from "vitest";
import { z } from "zod";
import {
  type ActingUser,
  coreRegistry,
  createInvoker,
  createRecord,
  createRegistry,
  defineOperation,
  invoke,
  requireExtensionObject,
  runMissesDue,
} from "../src/index.ts";
import { updateRecord } from "../src/operations/record.ts";
import { rawSql } from "./database.ts";
import { extId, manifest, reconcile } from "./extension-helpers.ts";
import { context, createUser, db, refusal, unique } from "./helpers.ts";

const ext = extId("steps");
const SERVICE = `${ext}.service`;
const SESSION = `${ext}.session`;
const PASS = `${ext}.pass`;
const ZONE = "Australia/Sydney";
const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const STATES = ["booked", "cancelled", "late", "late_back"];

const byPerson = { personApproves: true } as const;
const number = (label: string) => ({ type: "number", label, ...byPerson }) as const;
const COSTS = ["uses", "share", "amount", "no"].map((value) => ({ value, label: value }));
const bound = (n: 1 | 2 | 3) => ({
  at: "startsAt",
  daysBefore: { field: `service.days${n}Now` },
  atMinute: { field: `service.at${n}` },
  minutesBefore: { field: `service.minutes${n}` },
  zone: "tz",
});
const step = (n: 1 | 2 | 3) => ({
  from: bound(n),
  costs: { field: `service.costs${n}` },
  share: { field: `service.share${n}` },
  amount: { field: `service.amount${n}` },
});
const stepFields = (n: 1 | 2 | 3) => ({
  [`minutes${n}`]: number("Minutes"),
  [`days${n}`]: number("Days"),
  [`days${n}Now`]: {
    type: "formula",
    label: "Days now",
    expression: `coalesce(days${n}, 0)`,
  },
  [`at${n}`]: number("At"),
  [`costs${n}`]: { type: "select", label: "Costs", options: COSTS, ...byPerson },
  [`share${n}`]: number("Share"),
  [`amount${n}`]: { type: "currency", label: "Amount", ...byPerson },
});

const fixture = (id: string) =>
  manifest(id, {
    objects: {
      service: {
        label: "Service",
        plural: "Services",
        titleField: "name",
        fields: {
          name: { type: "text", label: "Name", required: true },
          price: { type: "currency", label: "Price", ...byPerson },
          pairOnly: { type: "boolean", label: "For two only" },
          ...stepFields(1),
          ...stepFields(2),
          ...stepFields(3),
        },
      },
      pass: {
        label: "Pass",
        plural: "Passes",
        titleField: "name",
        fields: {
          name: { type: "text", label: "Name" },
          person: { type: "relation", label: "Person", to: "person", required: true },
          uses: { type: "number", label: "Uses" },
        },
        allowance: {
          holds: { person: "person", uses: "uses", per: "total", spendsOn: { object: "session" } },
        },
      },
      session: {
        label: "Session",
        plural: "Sessions",
        titleField: "name",
        fields: {
          name: { type: "text", label: "Name" },
          service: { type: "relation", label: "Service", to: `${id}.service` },
          person: { type: "relation", label: "Person", to: "person" },
          with: { type: "relation", label: "With", to: "person" },
          withName: { type: "text", label: "With (name)" },
          startsAt: { type: "datetime", label: "Starts at" },
          endsAt: { type: "datetime", label: "Ends at" },
          tz: { type: "timezone", label: "Zone" },
          holder: { type: "text", label: "Paid from" },
          state: {
            type: "select",
            label: "State",
            options: STATES.map((value) => ({ value, label: value })),
          },
          ...cancelRuleFields(),
        },
        customer: { field: "person", read: ["service", "state"], write: [] },
        states: {
          field: "state",
          initial: "booked",
          create: { requiresOne: { when: "service.pairOnly", fields: ["with", "withName"] } },
          requests: { cancel: ["cancelled", "late"] },
          moves: [
            {
              from: "booked",
              to: "cancelled",
              by: ["staff", "customer"],
              window: { until: bound(1) },
              bindsStaff: true,
              final: true,
            },
            {
              from: "booked",
              to: "late",
              by: ["staff", "customer"],
              window: { from: bound(1), until: "startsAt" },
            },
            { from: "late", to: "late_back", by: ["host"], final: true },
          ],
        },
        personRules: { person: "person", enter: ["booked"], at: "startsAt", zone: "tz" },
        allowance: {
          spends: {
            person: "person",
            holder: "holder",
            spendIn: ["booked"],
            returnIn: ["cancelled", "late_back"],
            at: "startsAt",
          },
        },
        cancelRule: {
          cancelled: "cancelled",
          late: "late",
          back: { late: "late_back" },
          starts: "startsAt",
          ends: "endsAt",
          zone: "tz",
          title: "service.name",
          price: ["service.price"],
          steps: [step(1), step(2), step(3)],
        },
      },
    },
  } as never);

let admin: ActingUser;
const NOW = "2027-01-31T22:00:00.000Z";
/** Tuesday 2 February 2027, 5:00 pm in Sydney. */
const STARTS = "2027-02-02T06:00:00.000Z";
const plus = (iso: string, ms: number) => new Date(Date.parse(iso) + ms).toISOString();
const before = (ms: number, startsAt = STARTS) => plus(startsAt, -ms);
const at = (now: string, extra = {}) => context(admin, { clock: () => new Date(now), ...extra });

const write = z.record(z.string(), z.unknown());
const make = defineOperation({
  name: "fixture.stepMake",
  description: "Test fixture: books a session as a customer.",
  input: z.object({ values: write }),
  output: z.object({ id: z.string() }),
  permission: "records:write",
  risk: "write",
  async handler(input, ctx) {
    const object = requireExtensionObject(SESSION);
    return { id: await createRecord(ctx, object, input.values, { by: "customer" }) };
  },
});
const cancelIt = defineOperation({
  name: "fixture.stepCancel",
  description: "Test fixture: cancels a session as this mover.",
  input: z.object({ id: z.string(), by: z.enum(["customer", "staff"]) }),
  output: z.object({ ok: z.boolean() }),
  permission: "records:write",
  risk: "write",
  async handler(input, ctx) {
    const object = requireExtensionObject(SESSION);
    await updateRecord(ctx, object, input.id, { state: "cancel" }, { by: input.by });
    return { ok: true };
  },
});
const fixtures = createInvoker(createRegistry([...coreRegistry.list(), make, cancelIt]));

const create = async (object: string, values: Record<string, unknown>) =>
  ((await invoke("record.create", { object, values }, at(NOW))) as { id: string }).id;
const values = async (id: string) =>
  (
    (await invoke("record.get", { object: SESSION, id }, at(NOW))) as {
      values: Record<string, unknown>;
    }
  ).values;

async function person(): Promise<string> {
  const tag = unique("m");
  const made = await invoke(
    "person.create",
    { givenName: tag, emails: [{ email: `${tag}@steps.example` }] },
    context(admin),
  );
  await create(PASS, { name: "Pass", person: made.id, uses: 20 });
  return made.id as string;
}
const service = (own: Record<string, unknown>) =>
  create(SERVICE, { name: unique("Training"), price: 90, ...own });
const book = async (serviceId: string, who: string, own = {}, startsAt = STARTS) =>
  (
    (await fixtures.invoke(
      "fixture.stepMake",
      {
        values: {
          service: serviceId,
          person: who,
          startsAt,
          endsAt: plus(startsAt, HOUR),
          tz: ZONE,
          ...own,
        },
      },
      at(NOW),
    )) as { id: string }
  ).id;
const cancel = (id: string, now: string, by: "customer" | "staff" = "customer") =>
  fixtures.invoke("fixture.stepCancel", { id, by }, at(now));

/** The pack's own tool, as a person on the staff called it. */
const tool = (now: string) =>
  at(now, {
    actor: "extension",
    origin: { surface: "extension", extensionId: ext },
    extension: {
      id: ext,
      tool: {
        name: "preview",
        humanOnly: false,
        permission: null,
        calledBy: { account: admin.id, actor: "human" },
      },
      permissions: {
        read: [SESSION, SERVICE, "person"],
        write: [SESSION],
        operations: ["misses.preview", "misses.terms", "misses.letOff"],
        modules: ["ops"],
      },
    },
  });
const preview = (id: string, now: string) =>
  invoke("misses.preview", { object: SESSION, id }, tool(now)) as Promise<Record<string, unknown>>;
const charges = async (who: string) =>
  (
    await rawSql.all<{ amount: number; state: string }>(
      "SELECT amount, state FROM core_pending_charge WHERE person_id = ? ORDER BY created_at",
      who,
    )
  ).map((r) => ({ amount: Number(r.amount), state: r.state }));
const used = async (who: string) =>
  Number(
    (
      await rawSql.first<{ n: number }>(
        "SELECT coalesce(sum(p.used), 0) AS n FROM core_allowance_period p JOIN core_allowance a ON a.record_id = p.record_id WHERE a.person_id = ?",
        who,
      )
    )?.n ?? 0,
  );
const sweep = (now: string) => runMissesDue(db, { clock: () => new Date(now) });

/** Over 24 hours free, 4 to 24 a share, under 4 the session. */
const THREE = {
  minutes1: 24 * 60,
  costs1: "share",
  share1: 50,
  minutes2: 4 * 60,
  costs2: "uses",
};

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

it("passes the contract, and its mistakes are named", () => {
  expect(validateManifest(fixture("oksteps")).issues).toEqual([]);
  const broken = JSON.parse(JSON.stringify(fixture("badsteps")));
  delete broken.objects.session.cancelRule.price;
  delete broken.objects.service.fields.amount2.personApproves;
  broken.objects.session.states.create.requiresOne.when = "service.price";
  const paths = validateManifest(broken).issues.map((i) => i.path);
  expect(paths).toContain("objects.session.cancelRule.steps.0.share");
  expect(paths).toContain("objects.session.cancelRule.steps.1.amount");
  expect(paths).toContain("objects.session.states.create.requiresOne.when");
});

describe("three steps, each to the minute", () => {
  it("over 24 hours nothing, 4 to 24 half the price and the session back, under 4 the session", async () => {
    const who = await person();
    const kind = await service(THREE);
    const ids = [];
    for (let i = 0; i < 4; i++) ids.push(await book(kind, who));
    const [free, half, halfLast, whole] = ids as [string, string, string, string];
    expect(await used(who)).toBe(4);

    const limit = before(24 * HOUR);
    expect(await preview(free, before(24 * HOUR + MINUTE))).toMatchObject({
      cost: "free",
      freeUntil: limit,
      steps: [
        { from: null, cost: "free", charge: null },
        { from: limit, cost: "share", charge: 4500 },
        { from: before(4 * HOUR), cost: "uses", charge: null },
      ],
    });
    await cancel(free, before(24 * HOUR + MINUTE));
    expect((await values(free)).state).toBe("cancelled");

    expect(await preview(half, limit)).toMatchObject({
      cost: "part",
      charge: 4500,
      chargeOn: "next_payment",
    });
    await cancel(half, limit);
    expect(await values(half)).toMatchObject({ state: "late", missFee: 45, missBack: true });
    await cancel(halfLast, before(4 * HOUR + MINUTE));
    expect(await preview(whole, before(4 * HOUR))).toMatchObject({ cost: "used", charge: null });
    await cancel(whole, before(4 * HOUR));
    expect(await values(whole)).toMatchObject({ state: "late", missFee: null });

    // Nobody else could have taken it: settled on the next minute, not once it starts, and once.
    await sweep(before(4 * HOUR - MINUTE));
    await sweep(before(4 * HOUR - 2 * MINUTE));
    expect(await values(half)).toMatchObject({ state: "late_back", missOutcome: "fee" });
    expect(await values(whole)).toMatchObject({ state: "late", missOutcome: "used" });
    expect(await charges(who)).toEqual([
      { amount: 4500, state: "ordered" },
      { amount: 4500, state: "ordered" },
    ]);
    // The one cancelled last is the only session gone.
    expect(await used(who)).toBe(1);
  });

  it("a set amount, never more than the price; letting them off takes it back", async () => {
    const who = await person();
    const kind = await service({ minutes1: 1440, costs1: "amount", amount1: 60 });
    const cheap = await service({ price: 40, minutes1: 1440, costs1: "amount", amount1: 60 });
    const [one, two] = [await book(kind, who), await book(cheap, who)];
    expect(await preview(one, before(HOUR))).toMatchObject({ cost: "part", charge: 6000 });
    // As much as the price is the session itself.
    expect(await preview(two, before(HOUR))).toMatchObject({ cost: "used" });
    await cancel(one, before(HOUR));
    await sweep(before(HOUR));
    expect(await charges(who)).toEqual([{ amount: 6000, state: "ordered" }]);
    await invoke(
      "misses.letOff",
      { object: SESSION, id: one, reason: "Unwell" },
      tool(before(MINUTE)),
    );
    const order = await rawSql.first<{ state: string }>(
      "SELECT o.state FROM core_order o JOIN core_pending_charge c ON c.order_id = o.id WHERE c.person_id = ?",
      who,
    );
    expect(order?.state).toBe("cancelled");
    expect(await values(one)).toMatchObject({ state: "late_back", missOutcome: "let_off" });
  });

  it("only moving: a client can't cancel, and staff still can", async () => {
    const who = await person();
    const kind = await service({ ...THREE, costs1: "no", share1: null });
    const id = await book(kind, who);
    expect(await preview(id, before(5 * HOUR))).toMatchObject({
      steps: [{ cost: "free" }, { cost: "no" }, { cost: "uses" }],
    });
    const refused = await refusal(cancel(id, before(5 * HOUR)));
    expect(refused.details).toMatchObject({ rule: "state_window_closed", cancelRule: true });
    await cancel(id, before(5 * HOUR), "staff");
    expect((await values(id)).state).toBe("late");
  });

  it("a share with no price to take it of costs the session, as it says", async () => {
    const who = await person();
    const id = await book(await service({ ...THREE, price: null }), who);
    expect(await preview(id, before(5 * HOUR))).toMatchObject({ cost: "used" });
  });
});

describe("a clock time", () => {
  it("5:00 pm the day before, on both sides of a clock change; then midnight, on the day", async () => {
    const who = await person();
    const kind = await service({
      minutes1: 0,
      days1: 1,
      at1: 17 * 60,
      costs1: "share",
      share1: 50,
      minutes2: 0,
      at2: 0,
      costs2: "uses",
    });
    // Clocks go back at 3:00 am on Sunday 4 April 2027. It starts at 10:00 am that day, UTC+10.
    const starts = "2027-04-04T00:00:00.000Z";
    const five = "2027-04-03T06:00:00.000Z";
    const midnight = "2027-04-03T13:00:00.000Z";
    const id = await book(kind, who, {}, starts);
    expect((await preview(id, NOW)).steps).toEqual([
      { from: null, cost: "free", charge: null },
      { from: five, cost: "share", charge: 4500 },
      { from: midnight, cost: "uses", charge: null },
    ]);
    expect(await preview(id, plus(five, -MINUTE))).toMatchObject({ cost: "free" });
    expect(await preview(id, five)).toMatchObject({ cost: "part" });
    expect(await preview(id, midnight)).toMatchObject({ cost: "used" });
  });

  it("is told before anyone books", async () => {
    const kind = await service(THREE);
    const terms = (await invoke(
      "misses.terms",
      { object: SESSION, values: { service: kind, startsAt: STARTS, tz: ZONE } },
      tool(NOW),
    )) as { currency: string; steps: unknown[] };
    expect(terms.currency).toBe("AUD");
    expect(terms.steps).toHaveLength(3);
    expect(terms.steps[1]).toEqual({ from: before(24 * HOUR), cost: "share", charge: 4500 });
  });
});

describe("for two only", () => {
  it("can't be booked by one, and can with someone named or known", async () => {
    const [who, other] = [await person(), await person()];
    const pair = await service({ pairOnly: true });
    const alone = await refusal(book(pair, who));
    expect(alone.details).toMatchObject({
      rule: "state_requires_one",
      fields: ["with", "withName"],
    });
    expect(await book(pair, who, { withName: "Sam" })).toBeTruthy();
    const id = await book(pair, who, { with: other });
    // Nor can the second be taken off afterwards.
    await expect(
      invoke("record.update", { object: SESSION, id, values: { with: null } }, at(NOW)),
    ).rejects.toMatchObject({ details: { rule: "state_requires_one" } });
    expect(await book(await service({}), who)).toBeTruthy();
  });
});
