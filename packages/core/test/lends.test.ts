// Stage 185 (ADRs 2453 and 2454): things lent and brought back, on a fixture hire, its numbered and
// counted units, a class and its bookings. Checked, by the piece's "Done when" and its rules:
//
//   1  one numbered thing is out to one person at a time, and a pile to as many as there are, however
//      many ask at once; one that is late is not lent as if it were back
//   2  nobody can name a price: the host works it out, for people on a plan too, and charges it once
//   3  a locker is charged each month until it is given up, and nothing after; with no plan left it is
//      due back instead
//   4  borrowed with a booking: kept for its time, free again when it is cancelled or the answer
//      changes, moved when the class moves; none left is not offered
//   5  bought with a booking: off the shelf, and back on it when it is cancelled
import {
  GEAR,
  GEAR_CHOICES,
  gearChoiceFields,
  gearFields,
  HIRE_TERMS,
  hireFields,
  LENT_UNTIL_GIVEN_UP,
  loanFields,
  memberPlansField,
  memberPriceField,
  validateManifest,
} from "@composable-os/sdk";
import { beforeAll, describe, expect, it } from "vitest";
import {
  type ActingUser,
  type CustomerPrincipal,
  invoke,
  type OutsideInvocationContext,
  runLendsDue,
  runTimedMovesDue,
} from "../src/index.ts";
import { rawSql } from "./database.ts";
import { extId, manifest, reconcile } from "./extension-helpers.ts";
import { context, createUser, db, refusal, unique } from "./helpers.ts";

const ext = extId("lnd");
const o = (name: string) => `${ext}.${name}`;
const NOW = "2027-03-05T00:00:00.000Z";
const STARTS = "2027-03-10T08:00:00.000Z";
const ENDS = "2027-03-10T09:00:00.000Z";
const LATER = "2027-03-11T08:00:00.000Z";
const LATER_ENDS = "2027-03-11T09:00:00.000Z";
const at = (iso: string) => () => new Date(iso);

const select = (label: string, values: readonly string[]) => ({
  type: "select" as const,
  label,
  options: values.map((value) => ({ value, label: value })),
});

const fixture = manifest(ext, {
  permissions: {
    read: ["person"],
    operations: ["lend.options", "bring.options"],
    modules: ["ops"],
  },
  objects: {
    plan: {
      label: "Plan",
      plural: "Plans",
      titleField: "name",
      fields: { name: { type: "text", label: "Name", required: true } },
    },
    membership: {
      label: "Membership",
      plural: "Memberships",
      titleField: "name",
      fields: {
        name: { type: "text", label: "Name" },
        person: { type: "relation", label: "Person", to: "person" },
        plan: { type: "relation", label: "Plan", to: o("plan") },
        state: select("State", ["active", "ended"]),
      },
      states: {
        field: "state",
        initial: "active",
        moves: [{ from: "active", to: "ended", by: ["staff"], final: true }],
      },
      joined: { person: "person", states: ["active"], live: ["active"], plan: "plan" },
    },
    hire: {
      label: "Hire",
      plural: "Hire",
      titleField: "name",
      fields: {
        name: { type: "text", label: "Name", required: true },
        state: select("State", ["active", "retired"]),
        ...hireFields(),
        kind: select("Kind", ["gear", "locker"]),
        notBack: { type: "currency", label: "Not brought back" },
        ...memberPriceField(),
        ...memberPlansField(o("plan")),
      },
      states: {
        field: "state",
        initial: "active",
        moves: [{ from: "active", to: "retired", by: ["staff"] }],
      },
      public: { read: ["name"], when: [{ field: "state", in: ["active"] }] },
    },
    unit: {
      label: "Unit",
      plural: "Units",
      titleField: "name",
      fields: {
        name: { type: "text", label: "Name", required: true },
        hire: { type: "relation", label: "Of", to: o("hire"), required: true },
        shared: { type: "boolean", label: "Several alike" },
        most: { type: "number", label: "How many" },
        location: { type: "relation", label: "Location", to: "location" },
        state: select("State", ["active", "away"]),
      },
      states: {
        field: "state",
        initial: "active",
        moves: [{ from: "active", to: "away", by: ["staff"] }],
      },
      public: { read: ["name", "hire"], when: [{ field: "state", in: ["active"] }] },
    },
    loan: {
      label: "Loan",
      plural: "Loans",
      titleField: "name",
      fields: {
        name: { type: "text", label: "Name" },
        hire: { type: "relation", label: "What", to: o("hire"), required: true },
        unit: { type: "relation", label: "Which", to: o("unit"), required: true },
        person: { type: "relation", label: "Who", to: "person", required: true },
        count: { type: "number", label: "How many" },
        out: { type: "datetime", label: "Out", required: true },
        due: { type: "datetime", label: "Due back", required: true },
        ...loanFields(),
        charged: { type: "currency", label: "Charged", readOnly: true },
        state: select("State", ["booked", "out", "late", "back", "cancelled"]),
      },
      states: {
        field: "state",
        initial: "out",
        moves: [
          { from: "out", to: "booked", by: ["host"] },
          { from: "booked", to: "out", by: ["staff"] },
          { from: ["out", "late"], to: "back", by: ["staff", "customer"] },
          { from: "back", to: "out", by: ["staff"] },
          { from: "out", to: "late", by: ["host"] },
          { from: "booked", to: "cancelled", by: ["staff", "host"], final: true },
        ],
        after: [{ from: "out", to: "late", at: "due", minutesAfter: 60 }],
      },
      occupies: {
        thing: "unit",
        starts: "out",
        ends: "due",
        live: ["booked", "out", "late"],
        people: { field: "count", most: "most", shared: "shared" },
      },
      lends: {
        of: "hire",
        person: "person",
        each: "each",
        price: "price",
        paidTo: "paidTo",
        source: "source",
        given: "given",
        pooled: "pooled",
        charged: "charged",
        terms: { ...HIRE_TERMS, notBack: "notBack" },
        unit: { of: "hire", live: ["active"], location: "location" },
        giveUp: { stopped: "stopped", atOnce: { field: "kind", in: ["locker"] } },
        states: {
          booked: "booked",
          out: "out",
          late: "late",
          back: "back",
          cancelled: "cancelled",
        },
      },
      unique: [
        { fields: ["unit"], states: ["out", "late"], whenEmpty: "pooled" },
        { fields: ["hire", "person"], states: ["out", "late"], whenEmpty: "given" },
      ],
      customer: {
        field: "person",
        read: ["name", "hire", "unit", "out", "due", "each", "price", "paidTo", "state", "stopped"],
        write: ["hire", "unit", "each", "state", "stopped"],
        createOnly: ["hire", "unit", "each"],
      },
    },
    product: {
      label: "Product",
      plural: "Products",
      titleField: "name",
      fields: {
        name: { type: "text", label: "Name", required: true },
        price: { type: "currency", label: "Price" },
      },
      sellable: { price: "price", goods: {} },
      stock: { startsOff: true },
      public: { read: ["name", "price"] },
    },
    thing: {
      label: "Thing",
      plural: "Things",
      titleField: "name",
      fields: {
        name: { type: "text", label: "Name", required: true },
        ...gearFields(),
        lend: { type: "relation", label: "Lend", to: o("hire") },
        buy: { type: "relation", label: "Buy", to: o("product") },
      },
      gear: GEAR,
    },
    klass: {
      label: "Class",
      plural: "Classes",
      titleField: "name",
      fields: {
        name: { type: "text", label: "Name", required: true },
        startsAt: { type: "datetime", label: "Starts at" },
        endsAt: { type: "datetime", label: "Ends at" },
        needs: { type: "relation", label: "Gear", to: o("thing"), many: true },
        state: select("State", ["on", "off"]),
      },
      states: {
        field: "state",
        initial: "on",
        moves: [{ from: "on", to: "off", by: ["staff"] }],
      },
      bring: { gear: "needs" },
      public: { read: ["name", "startsAt"] },
    },
    booking: {
      label: "Booking",
      plural: "Bookings",
      titleField: "name",
      fields: {
        name: { type: "text", label: "Name" },
        klass: { type: "relation", label: "Class", to: o("klass") },
        person: { type: "relation", label: "Person", to: "person" },
        state: select("State", ["booked", "came", "cancelled"]),
        ...gearChoiceFields(),
      },
      states: {
        field: "state",
        initial: "booked",
        moves: [
          { from: "booked", to: "cancelled", by: ["customer", "staff"] },
          { from: "booked", to: "came", by: ["staff"] },
        ],
      },
      customer: {
        field: "person",
        read: ["person", "klass", "state", "gear", "gearDue", "gearPaid"],
        write: ["klass", "gear", "state"],
      },
      bringOf: {
        person: "person",
        of: ["klass"],
        at: "klass.startsAt",
        until: "klass.endsAt",
        ...GEAR_CHOICES,
        enter: ["booked"],
        leave: ["cancelled"],
      },
    },
  },
} as never);

type Out = Record<string, unknown> & { id: string; values: Record<string, unknown> };
let admin: ActingUser;

const staff = (name: string, input: unknown, now = NOW) =>
  invoke(name as never, input as never, context(admin, { clock: at(now) })) as Promise<Out>;
const create = async (object: string, values: Record<string, unknown>, now = NOW) =>
  (await staff("record.create", { object: o(object), values }, now)).id;
const update = (object: string, id: string, values: Record<string, unknown>, now = NOW) =>
  staff("record.update", { object: o(object), id, values }, now);
const read = async (object: string, id: string) =>
  (await staff("record.get", { object: o(object), id })).values;

const asks =
  (principal: CustomerPrincipal) =>
  (name: string, input: unknown, now = NOW) =>
    invoke(
      name as never,
      input as never,
      {
        principal,
        db,
        origin: { surface: "client" },
        clock: at(now),
        tool: { extension: ext, tool: "make" },
      } as unknown as OutsideInvocationContext,
    ) as Promise<Out>;

const someone = async (name: string) => {
  const { id: personId } = await staff("person.create", { givenName: unique(name) });
  const call = asks({ kind: "customer", customerId: `cus_${unique("c")}`, personId });
  return { personId, call };
};

/** Gives someone a plan with a payment coming in this currency. */
async function onAPlan(personId: string) {
  const id = `sub_${unique("s")}`;
  await rawSql.run(
    `INSERT INTO core_subscription (id, payer_person_id, holder_person_id, email, placed_as,
       plan_object, plan_id, plan_title, amount, currency, interval, interval_count, state,
       provider, provider_ref, customer_ref, current_period_end, cancel_at_period_end, observed_at, created_at, updated_at)
     VALUES (?, ?, ?, 'a@example.com', 'staff', 'x.plan', 'p', 'Unlimited', 5000, 'AUD', 'month', 1,
       'active', 'fake', ?, ?, '2027-04-01T00:00:00.000Z', false, ?, ?, ?)`,
    id,
    personId,
    personId,
    `r_${id}`,
    `c_${id}`,
    NOW,
    NOW,
    NOW,
  );
  return id;
}
const moveTo = (subscription: string, state: string) =>
  rawSql.run(
    "UPDATE core_subscription SET state = ?, version = version + 1, observed_at = '2027-03-06T00:00:00.000Z' WHERE id = ?",
    state,
    subscription,
  );
const charges = async (personId: string) =>
  (
    await rawSql.all<{ title: string; amount: number; state: string }>(
      "SELECT title, amount, state FROM core_pending_charge WHERE person_id = ? ORDER BY created_at, id",
      personId,
    )
  ).map((r) => ({ ...r, amount: Number(r.amount) }));

const numbered = async (hire: string, names: string[]) => {
  const ids: string[] = [];
  for (const name of names) ids.push(await create("unit", { hire, name }));
  return ids;
};
const pile = (hire: string, most: number) =>
  create("unit", { hire, name: "Belt", shared: true, most });
const said = (...items: [string, string][]) => ({
  items: items.map(([item, way]) => ({ item, way })),
});
const loansOf = async (personId: string) =>
  (
    await staff("record.list", {
      object: o("loan"),
      filter: { field: "person", op: "eq", value: personId },
    })
  ).items as { id: string; values: Record<string, unknown> }[];

const unitOf = (loan: Record<string, unknown> | undefined) =>
  (loan?.unit as { id?: string } | undefined)?.id ?? loan?.unit;

/** A free locker by the month, and somebody about to take it in the app. */
async function lockerFor(name: string) {
  const hire = await create("hire", { name, kind: "locker", monthPrice: 0, open: true });
  await numbered(hire, [`${name} 1`, `${name} 2`]);
  const priya = await someone("Priya");
  const take = () =>
    priya.call("my.create", { object: o("loan"), values: { hire, each: "month" } });
  return { hire, priya, take };
}

beforeAll(async () => {
  admin = await createUser("admin");
  await rawSql.run(
    `INSERT INTO core_settings (key, value, updated_at) VALUES ('order_currency', '"AUD"', ?)
     ON CONFLICT (key) DO UPDATE SET value = excluded.value`,
    NOW,
  );
  await reconcile(fixture);
  await rawSql.run(
    "INSERT INTO core_extensions (id, source, status, version, commit_oid, manifest, user_id, installed_at, updated_at) VALUES (?, 'shipped', 'active', '1.0.0', 'c1', ?, ?, ?, ?)",
    ext,
    JSON.stringify({
      ...fixture,
      tools: { make: { description: "x", risk: "write", audiences: ["customer"] } },
    }),
    admin.id,
    NOW,
    NOW,
  );
});

describe("one thing, one person at a time", () => {
  it("is a valid declaration, and says what is wrong with a bad one", () => {
    expect(validateManifest(fixture).issues ?? []).toEqual([]);
    const loan = (fixture.objects as Record<string, Record<string, unknown>>).loan;
    const bad = validateManifest({
      ...fixture,
      objects: { ...fixture.objects, loan: { ...loan, occupies: undefined } },
    } as never);
    expect(JSON.stringify(bad)).toContain("must declare occupies");
  });

  it("picks a free one, says when it is due, and never lends it twice at once", async () => {
    const hire = await create("hire", { name: "Harness" });
    await numbered(hire, ["Harness 10", "Harness 2"]);
    const people = await Promise.all(["Priya", "Tom", "Mei"].map(someone));
    const first = await create("loan", { hire, person: people[0]?.personId });
    expect(await read("loan", first)).toMatchObject({ name: "Harness 2", state: "out", price: 0 });
    const all = await Promise.allSettled(
      people.map((p) => create("loan", { hire, person: p.personId })),
    );
    expect(all.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    const { items } = await staff("record.list", {
      object: o("loan"),
      filter: { field: "hire", op: "eq", value: hire },
    });
    expect(items).toHaveLength(2);
    // Back: one press, and it can go again.
    await update("loan", first, { state: "back" });
    await create("loan", { hire, person: people[2]?.personId });
  });

  it("lends a pile to as many people as there are", async () => {
    const hire = await create("hire", { name: "Belt" });
    await pile(hire, 3);
    const people = await Promise.all(["A", "B", "C", "D", "E"].map(someone));
    const all = await Promise.allSettled(
      people.map((p) => create("loan", { hire, person: p.personId })),
    );
    expect(all.filter((r) => r.status === "fulfilled")).toHaveLength(3);
  });

  it("charges the amount set for one not brought back, once, and only while it is out", async () => {
    const hire = await create("hire", { name: "Vest", notBack: 40 });
    const tom = await someone("Tom");
    await numbered(hire, ["Vest 1"]);
    const loan = await create("loan", { hire, person: tom.personId });
    const charge = (amount: number) =>
      staff("lend.charge", { object: o("loan"), id: loan, amount });
    expect(await refusal(charge(4))).toMatchObject({ details: { reason: "amount_changed" } });
    const both = await Promise.allSettled([charge(40), charge(40)]);
    expect(both.some((r) => r.status === "fulfilled")).toBe(true);
    expect(await charges(tom.personId)).toEqual([
      expect.objectContaining({ title: "Not brought back: Vest 1", amount: 4000 }),
    ]);
    expect(await refusal(charge(40))).toMatchObject({ details: { reason: "charged" } });
    await update("loan", loan, { state: "back" });
    expect(await refusal(charge(40))).toMatchObject({ details: { reason: "not_out" } });
  });

  it("does not lend one that is late as if it were back", async () => {
    const hire = await create("hire", { name: "Rope", length: 2, lengthUnit: "hours" });
    const [unit] = await numbered(hire, ["Rope 1"]);
    const tom = await someone("Tom");
    const loan = await create("loan", { hire, person: tom.personId });
    expect(await read("loan", loan)).toMatchObject({ due: "2027-03-05T02:00:00.000Z" });
    const after = "2027-03-05T03:30:00.000Z";
    await runTimedMovesDue(db, { clock: at(after) });
    expect((await read("loan", loan)).state).toBe("late");
    const mei = await someone("Mei");
    expect(
      await refusal(create("loan", { hire, person: mei.personId, unit }, after)),
    ).toMatchObject({ details: { rule: "none_free" } });
    await update("loan", loan, { state: "back" }, after);
    await create("loan", { hire, person: mei.personId, unit }, after);
  });
});

describe("what it costs", () => {
  it("is the host's to say, less for people on the plan, and charged once", async () => {
    const plan = await create("plan", { name: "Unlimited" });
    const hire = await create("hire", {
      name: "Wraps",
      price: 3,
      memberPrice: 0,
      memberPlans: [plan],
    });
    await pile(hire, 9);
    const [tom, mei] = [await someone("Tom"), await someone("Mei")];
    await create("membership", { person: mei.personId, plan });
    const paid = await create("loan", { hire, person: tom.personId });
    expect(await read("loan", paid)).toMatchObject({ price: 3, given: true });
    expect(await charges(tom.personId)).toEqual([{ title: "Belt", amount: 300, state: "ordered" }]);
    expect((await read("loan", await create("loan", { hire, person: mei.personId }))).price).toBe(
      0,
    );
    expect(await charges(mei.personId)).toEqual([]);
    expect(await refusal(create("loan", { hire, person: tom.personId, price: 0 }))).toMatchObject({
      code: "invalid_input",
    });
  });

  it("lets somebody take a locker in the app, with a plan to put it on", async () => {
    const hire = await create("hire", { name: "Locker", monthPrice: 20, open: true });
    const [one, two] = await numbered(hire, ["Locker 12", "Locker 14"]);
    const [priya, tom] = [await someone("Priya"), await someone("Tom")];
    await onAPlan(priya.personId);
    const { items } = await priya.call("lend.options", { object: o("loan") });
    const mine = (items as { id: string }[]).find((i) => i.id === hire);
    expect(mine).toMatchObject({
      name: "Locker",
      ways: [{ each: "month", price: 20, full: 20 }],
      left: 2,
      units: [{ name: "Locker 12" }, { name: "Locker 14" }],
    });
    const make = (values: Record<string, unknown>) => ({ object: o("loan"), values });
    expect(
      await refusal(tom.call("my.create", make({ hire, unit: one, each: "month" }))),
    ).toMatchObject({ details: { rule: "no_payment_coming" } });
    const taken = await priya.call("my.create", make({ hire, unit: one, each: "month" }));
    expect(taken.values).toMatchObject({ name: "Locker 12", price: 20, state: "out" });
    expect(await charges(priya.personId)).toMatchObject([{ amount: 2000, state: "waiting" }]);
    // One each of what people take themselves.
    expect(
      await refusal(priya.call("my.create", make({ hire, unit: two, each: "month" }))),
    ).toMatchObject({ details: { rule: "unique" } });
    // Nobody lends themselves what the desk lends.
    const desk = await create("hire", { name: "Harness" });
    await numbered(desk, ["Harness 1"]);
    expect(await refusal(priya.call("my.create", make({ hire: desk })))).toMatchObject({
      details: { rule: "ask_desk" },
    });
  });

  it("charges a locker each month until the day it is given up", async () => {
    const hire = await create("hire", {
      ...{ name: "Locker", kind: "locker", monthPrice: 20, open: true },
    });
    await numbered(hire, ["Locker 1"]);
    const priya = await someone("Priya");
    await onAPlan(priya.personId);
    const { id } = await priya.call(
      "my.create",
      { object: o("loan"), values: { hire, each: "month" } },
      "2027-01-31T01:00:00.000Z",
    );
    expect(await read("loan", id)).toMatchObject({
      due: LENT_UNTIL_GIVEN_UP,
      paidTo: "2027-02-28T01:00:00.000Z",
    });
    await runLendsDue(db, { clock: at("2027-02-28T00:59:00.000Z") });
    expect(await charges(priya.personId)).toHaveLength(1);
    const renew = () => runLendsDue(db, { clock: at("2027-02-28T01:00:00.000Z") });
    await Promise.all([renew(), renew()]);
    await renew();
    expect((await charges(priya.personId)).map((c) => c.amount)).toEqual([2000, 2000]);
    expect((await read("loan", id)).paidTo).toBe("2027-03-31T01:00:00.000Z");
    await priya.call(
      "my.update",
      { object: o("loan"), id, values: { state: "back" } },
      "2027-03-31T00:30:00.000Z",
    );
    await runLendsDue(db, { clock: at("2027-04-30T01:00:00.000Z") });
    expect(await charges(priya.personId)).toHaveLength(2);
    // Free for the next person at once.
    const tom = await someone("Tom");
    await create("loan", { hire, person: tom.personId, each: "month" });
  });

  it("keeps gear out until the desk has it, charged no more once it is given up", async () => {
    const hire = await create("hire", {
      name: "Harness",
      kind: "gear",
      price: 0,
      weekPrice: 5,
      open: true,
    });
    const [unit] = await numbered(hire, ["Harness 1"]);
    const [priya, tom] = [await someone("Priya"), await someone("Tom")];
    await onAPlan(priya.personId);
    const { id } = await priya.call("my.create", {
      object: o("loan"),
      values: { hire, each: "week" },
    });
    const change = (values: Record<string, unknown>) =>
      priya.call("my.update", { object: o("loan"), id, values });
    // It is in their bag: saying it is back is the desk's.
    expect(await refusal(change({ state: "back" }))).toMatchObject({
      details: { rule: "ask_desk" },
    });
    const due = "2027-03-12T00:00:00.000Z";
    await change({ stopped: true });
    expect(await read("loan", id)).toMatchObject({ state: "out", due, paidTo: null });
    expect(await refusal(change({ stopped: false }))).toMatchObject({
      details: { rule: "not_kept" },
    });
    await runLendsDue(db, { clock: at("2027-04-30T00:00:00.000Z") });
    expect(await charges(priya.personId)).toHaveLength(1);
    // Nobody else is lent it, before it is due or after, until it is back.
    const lend = (now: string) => create("loan", { hire, unit, person: tom.personId }, now);
    for (const now of [NOW, "2027-03-12T03:00:00.000Z"]) {
      expect(await refusal(lend(now))).toMatchObject({ details: { rule: "none_free" } });
    }
    await update("loan", id, { state: "back" });
    await lend(NOW);
  });

  it("is not charged for the next week by a renewal that crosses with giving it up", async () => {
    const hire = await create("hire", { name: "Harness", kind: "gear", weekPrice: 5, open: true });
    await numbered(hire, ["Harness 1"]);
    const priya = await someone("Priya");
    await onAPlan(priya.personId);
    const { id } = await priya.call("my.create", {
      object: o("loan"),
      values: { hire, each: "week" },
    });
    const now = "2027-03-12T00:00:00.000Z";
    const input = { object: o("loan"), id, values: { stopped: true } };
    const [gave] = await Promise.allSettled([
      priya.call("my.update", input, now),
      runLendsDue(db, { clock: at(now) }),
    ]);
    if (gave.status === "rejected") await priya.call("my.update", input, now);
    const { due, paidTo } = await read("loan", id);
    expect(paidTo).toBeNull();
    // What they paid for is what they have: a week, or two when the renewal was first.
    const paid = (await charges(priya.personId)).length;
    expect(due).toBe(paid === 1 ? now : "2027-03-19T00:00:00.000Z");
  });

  it("does not let somebody on hold take one, while the desk still can lend it", async () => {
    const hire = await create("hire", {
      name: "Locker",
      kind: "locker",
      monthPrice: 0,
      open: true,
    });
    await numbered(hire, ["Locker 1"]);
    const priya = await someone("Priya");
    await rawSql.run(
      "INSERT INTO core_person_stop (id, person_id, kind, covers, words, note, starts_at, set_at) VALUES (?, ?, 'staff', 'both', 'See us first', 'Private', ?, ?)",
      unique("pst"),
      priya.personId,
      NOW,
      NOW,
    );
    const values = { hire, each: "month" };
    const refused = await refusal(priya.call("my.create", { object: o("loan"), values }));
    expect(refused).toMatchObject({ details: { rule: "person_on_hold" } });
    expect(JSON.stringify(refused)).not.toContain("Private");
    await create("loan", { ...values, person: priya.personId });
  });

  it.each(["suspended", "health"])("asks what a booking asks: not while %s", async (kind) => {
    const { hire, priya, take } = await lockerFor("Locker");
    await rawSql.run(
      "INSERT INTO core_person_stop (id, person_id, kind, covers, words, starts_at, set_at) VALUES (?, ?, ?, 'both', 'See us first', ?, ?)",
      unique("pst"),
      priya.personId,
      kind,
      NOW,
      NOW,
    );
    expect(await refusal(take())).toMatchObject({ details: { rule: "person_on_hold" } });
    await create("loan", { hire, each: "month", person: priya.personId });
  });

  it("asks what a booking asks: a parent's signature, then who to call", async () => {
    const { hire, priya, take } = await lockerFor("Locker");
    await staff("person.birthDate.set", { personId: priya.personId, birthDate: "2012-05-01" });
    await staff("ages.updateSettings", { parentSigns: true });
    await staff("care.updateSettings", { emergency: "needed" });
    try {
      expect(await refusal(take())).toMatchObject({
        details: { rule: "guardian_signs", self: true },
      });
      await staff("ages.updateSettings", { parentSigns: false });
      expect(await refusal(take())).toMatchObject({
        details: { rule: "emergency_contact_needed", self: true },
      });
      // The desk sees who it is, and decides.
      await create("loan", { hire, each: "month", person: priya.personId });
    } finally {
      await staff("ages.updateSettings", { parentSigns: false });
      await staff("care.updateSettings", { emergency: "off" });
    }
  });

  it("keeps what it is, which one and how it is paid from being changed later", async () => {
    const hire = await create("hire", {
      name: "Locker",
      kind: "locker",
      monthPrice: 0,
      open: true,
    });
    const [, two] = await numbered(hire, ["Locker 1", "Locker 2"]);
    const priya = await someone("Priya");
    const { id } = await priya.call("my.create", {
      object: o("loan"),
      values: { hire, each: "month" },
    });
    for (const values of [{ unit: two }, { each: "week" }, { hire }]) {
      expect(
        await refusal(priya.call("my.update", { object: o("loan"), id, values })),
      ).toMatchObject({ code: "invalid_input" });
    }
  });

  it("waits for a person when an AI lends something, because it is charged for", async () => {
    const hire = await create("hire", { name: "Wraps", price: 3 });
    await pile(hire, 9);
    const tom = await someone("Tom");
    const asked = await refusal(
      invoke(
        "record.create" as never,
        { object: o("loan"), values: { hire, person: tom.personId } } as never,
        context(admin, { clock: at(NOW), actor: "assistant" }),
      ),
    );
    expect(asked.code).toBe("pending_approval");
    expect(await charges(tom.personId)).toEqual([]);
  });

  it("is due back, never charged, when the plan it was paid with has ended", async () => {
    const hire = await create("hire", { name: "Locker", weekPrice: 5, open: true });
    await numbered(hire, ["Locker 1"]);
    const priya = await someone("Priya");
    const sub = await onAPlan(priya.personId);
    const { id } = await priya.call("my.create", {
      object: o("loan"),
      values: { hire, each: "week" },
    });
    await rawSql.run(
      "UPDATE core_subscription SET state = 'ended', version = version + 1, observed_at = '2027-03-06T00:00:00.000Z' WHERE id = ?",
      sub,
    );
    const due = "2027-03-12T00:00:00.000Z";
    await runLendsDue(db, { clock: at(due) });
    expect(await read("loan", id)).toMatchObject({ due, paidTo: null, state: "out" });
    expect(await charges(priya.personId)).toHaveLength(1);
    await runTimedMovesDue(db, { clock: at("2027-03-12T01:30:00.000Z") });
    expect((await read("loan", id)).state).toBe("late");
  });

  it("stays theirs while the plan is paused, paid with the first payment after it", async () => {
    const hire = await create("hire", { name: "Locker", weekPrice: 5, open: true });
    await numbered(hire, ["Locker 1"]);
    const priya = await someone("Priya");
    const sub = await onAPlan(priya.personId);
    const { id } = await priya.call("my.create", {
      object: o("loan"),
      values: { hire, each: "week" },
    });
    await moveTo(sub, "paused");
    for (const day of ["2027-03-12", "2027-03-19", "2027-03-19"]) {
      await runLendsDue(db, { clock: at(`${day}T00:00:00.000Z`) });
    }
    expect(await read("loan", id)).toMatchObject({
      paidTo: "2027-03-26T00:00:00.000Z",
      state: "out",
    });
    // Each week once, waiting for the plan: none is an order to pay now.
    const waiting = await rawSql.all(
      "SELECT amount::int AS amount, state, subscription_id FROM core_pending_charge WHERE person_id = ?",
      priya.personId,
    );
    expect(waiting).toEqual(
      Array.from({ length: 3 }, () => ({ amount: 500, state: "waiting", subscription_id: sub })),
    );
    // Given up while it is paused: nothing more.
    await priya.call("my.update", { object: o("loan"), id, values: { stopped: true } });
    await runLendsDue(db, { clock: at("2027-03-26T00:00:00.000Z") });
    expect(await charges(priya.personId)).toHaveLength(3);
  });

  it("stays free while the plan it came with is paused, and is due back once that ends", async () => {
    const plan = await create("plan", { name: "Unlimited" });
    const hire = await create("hire", {
      name: "Locker",
      weekPrice: 5,
      memberPrice: 0,
      memberPlans: [plan],
      open: true,
    });
    await numbered(hire, ["Locker 1"]);
    const priya = await someone("Priya");
    const sub = await onAPlan(priya.personId);
    const membership = await create("membership", { person: priya.personId, plan });
    const { id } = await priya.call("my.create", {
      object: o("loan"),
      values: { hire, each: "week" },
    });
    await moveTo(sub, "paused");
    await update("membership", membership, { state: "ended" });
    await runLendsDue(db, { clock: at("2027-03-12T00:00:00.000Z") });
    expect((await read("loan", id)).paidTo).toBe("2027-03-19T00:00:00.000Z");
    await moveTo(sub, "ended");
    await runLendsDue(db, { clock: at("2027-03-19T00:00:00.000Z") });
    expect(await read("loan", id)).toMatchObject({ due: "2027-03-19T00:00:00.000Z", paidTo: null });
    expect(await charges(priya.personId)).toEqual([]);
  });
});

describe("at several locations", () => {
  it("says where each is, their own first, and never picks one somewhere else for them", async () => {
    const place = async (name: string, shown = true) =>
      (await staff("location.create", { name: unique(name), public: shown })).id;
    const [annexe, hidden] = [await place("Annexe"), await place("Store", false)];
    const main = "loc_00000000000000000000000001";
    const hire = await create("hire", {
      name: "Locker",
      kind: "locker",
      monthPrice: 0,
      open: true,
    });
    const at12 = (location: string) => create("unit", { hire, name: "Locker 12", location });
    const [here, there] = [await at12(main), await at12(annexe)];
    const away = await at12(hidden);
    const [priya, tom] = [await someone("Priya"), await someone("Tom")];
    await rawSql.run(
      "INSERT INTO core_person_location (person_id, location_id, set_at) VALUES (?, ?, ?)",
      priya.personId,
      annexe,
      NOW,
    );
    const free = async (who: typeof priya) =>
      (
        (await who.call("lend.options", { object: o("loan") })).items as {
          id: string;
          left: number;
          units: { id: string; place: string }[];
        }[]
      ).find((i) => i.id === hire);
    expect(await free(priya)).toMatchObject({
      left: 2,
      units: [
        { id: there, place: expect.stringContaining("Annexe") },
        { id: here, place: expect.any(String) },
      ],
    });
    expect((await free(tom))?.units.map((u) => u.id)).toEqual([here, there]);
    const take = (who: typeof priya, unit?: string) =>
      who.call("my.create", {
        object: o("loan"),
        values: { hire, each: "month", ...(unit ? { unit } : {}) },
      });
    expect(unitOf((await take(priya)).values)).toBe(there);
    // One at a location the public is not told of is not theirs to take.
    expect(await refusal(take(tom, away))).toMatchObject({ details: { rule: "none_free" } });
    expect(unitOf((await take(tom)).values)).toBe(here);
    const mei = await someone("Mei");
    expect(await refusal(take(mei))).toMatchObject({ details: { rule: "none_free" } });
    // At the desk, only what is at the location asked for.
    const desk = await staff("lend.options", { object: o("loan"), of: hire, location: annexe });
    expect(desk.items).toMatchObject([{ left: 0, units: [] }]);
  });
});

describe("with a booking", () => {
  const shoes = async (count: number) => {
    const hire = await create("hire", { name: "Shoes" });
    await pile(hire, count);
    const thing = await create("thing", {
      name: unique("Shoes"),
      must: true,
      borrow: true,
      borrowPrice: 3,
      lend: hire,
    });
    const klass = await create("klass", {
      name: "Climb",
      startsAt: STARTS,
      endsAt: ENDS,
      needs: [thing],
    });
    return { hire, thing, klass };
  };

  it("keeps one for the class, charges it with the booking alone, and frees it when cancelled", async () => {
    const { thing, klass } = await shoes(1);
    const [priya, tom] = [await someone("Priya"), await someone("Tom")];
    const values = { klass, gear: said([thing, "borrow"]) };
    const book = () => priya.call("my.create", { object: o("booking"), values });
    const { id } = await book();
    expect(await loansOf(priya.personId)).toMatchObject([
      { values: { state: "booked", out: STARTS, due: ENDS, price: 3 } },
    ]);
    expect(await charges(priya.personId)).toEqual([]);
    const asked = await tom.call("bring.options", { object: o("booking"), values: { klass } });
    expect(asked.gear).toMatchObject([{ gone: ["borrow"], ways: [{ way: "own" }] }]);
    expect(await refusal(tom.call("my.create", { object: o("booking"), values }))).toMatchObject({
      details: { rule: "gear", changed: true },
    });
    // Hers is still offered to her.
    const hers = await priya.call("bring.options", { object: o("booking"), id });
    expect(hers.gear).toMatchObject([{ gone: [], said: "borrow" }]);
    await priya.call("my.update", { object: o("booking"), id, values: { state: "cancelled" } });
    expect((await loansOf(priya.personId))[0]?.values.state).toBe("cancelled");
    await tom.call("my.create", { object: o("booking"), values });
  });

  it("gives the last one to one of two who book at once", async () => {
    const { thing, klass } = await shoes(1);
    const people = await Promise.all(["Priya", "Tom", "Mei"].map(someone));
    const all = await Promise.allSettled(
      people.map((p) =>
        p.call("my.create", {
          object: o("booking"),
          values: { klass, gear: said([thing, "borrow"]) },
        }),
      ),
    );
    expect(all.filter((r) => r.status === "fulfilled")).toHaveLength(1);
  });

  it("lets it go when they bring their own after all, and keeps it once they have it", async () => {
    const { thing, klass } = await shoes(2);
    const priya = await someone("Priya");
    const { id } = await priya.call("my.create", {
      object: o("booking"),
      values: { klass, gear: said([thing, "borrow"]) },
    });
    const change = (way: string) =>
      priya.call("my.update", {
        object: o("booking"),
        id,
        values: { gear: said([thing, way]) },
      });
    await change("own");
    expect((await loansOf(priya.personId)).map((l) => l.values.state)).toEqual(["cancelled"]);
    await change("borrow");
    const loan = (await loansOf(priya.personId)).find((l) => l.values.state === "booked");
    await update("loan", String(loan?.id), { state: "out" });
    await update("booking", id, { state: "came" });
    expect((await read("loan", String(loan?.id))).state).toBe("out");
  });

  it("moves with its class, and is let go when it isn't free then", async () => {
    const { hire, thing, klass } = await shoes(1);
    const [priya, tom] = [await someone("Priya"), await someone("Tom")];
    await priya.call("my.create", {
      object: o("booking"),
      values: { klass, gear: said([thing, "borrow"]) },
    });
    await update("klass", klass, { startsAt: LATER, endsAt: LATER_ENDS });
    expect(await loansOf(priya.personId)).toMatchObject([
      { values: { state: "booked", out: LATER, due: LATER_ENDS } },
    ]);
    await create("loan", { hire, person: tom.personId, out: STARTS, due: ENDS });
    await update("klass", klass, { startsAt: STARTS, endsAt: ENDS });
    expect((await loansOf(priya.personId))[0]?.values.state).toBe("cancelled");
  });

  /** A class with this many people, each borrowing one of a numbered hire or a pile. */
  const borrowed = async (names: string[] | number, people: number) => {
    const hire = await create("hire", { name: "Harness" });
    const units = Array.isArray(names) ? await numbered(hire, names) : [await pile(hire, names)];
    const thing = await create("thing", {
      name: unique("Harness"),
      borrow: true,
      borrowPrice: 0,
      lend: hire,
    });
    const values = { name: "Climb", startsAt: STARTS, endsAt: ENDS, needs: [thing] };
    const klass = await create("klass", values);
    const loans: string[] = [];
    for (let i = 0; i < people; i += 1) {
      const { personId, call } = await someone("Priya");
      const answers = { klass, gear: said([thing, "borrow"]) };
      await call("my.create", { object: o("booking"), values: answers });
      loans.push(String((await loansOf(personId))[0]?.id));
    }
    const kept = () => Promise.all(loans.map((id) => read("loan", id)));
    return { hire, units, thing, klass, kept };
  };

  it("moves two numbered ones with their class, each keeping its own", async () => {
    const { klass, units, kept } = await borrowed(["Harness 1", "Harness 2"], 2);
    // An overlapping time too: neither is in the other's way.
    for (const [startsAt, endsAt] of [
      [LATER, LATER_ENDS],
      ["2027-03-11T08:30:00.000Z", "2027-03-11T09:30:00.000Z"],
    ]) {
      await update("klass", klass, { startsAt, endsAt });
      const loans = await kept();
      expect(loans).toMatchObject([
        { state: "booked", out: startsAt, name: "Harness 1" },
        { state: "booked", out: startsAt, name: "Harness 2" },
      ]);
      expect(loans.map(unitOf)).toEqual(units);
    }
  });

  it("gives another one to whoever's own is out then, and never one twice", async () => {
    const { hire, units, klass, kept } = await borrowed(["Harness 1", "Harness 2"], 2);
    await numbered(hire, ["Harness 3"]);
    const tom = await someone("Tom");
    await create("loan", {
      ...{ hire, person: tom.personId, unit: units[0] },
      ...{ out: LATER, due: LATER_ENDS },
    });
    await update("klass", klass, { startsAt: LATER, endsAt: LATER_ENDS });
    expect(await kept()).toMatchObject([
      { state: "booked", name: "Harness 3" },
      { state: "booked", name: "Harness 2" },
    ]);
  });

  it("moves as many of a pile as are free then, and lets the others go", async () => {
    const { hire, klass, kept } = await borrowed(3, 3);
    for (const name of ["Tom", "Mei"]) {
      const { personId } = await someone(name);
      await create("loan", { hire, person: personId, out: LATER, due: LATER_ENDS });
    }
    await update("klass", klass, { startsAt: LATER, endsAt: LATER_ENDS });
    expect((await kept()).map((l) => l.state)).toEqual(["booked", "cancelled", "cancelled"]);
  });

  it("keeps two different numbered ones for two things on one booking", async () => {
    const { hire, thing, klass } = await borrowed(["Harness 1", "Harness 2"], 0);
    const second = await create("thing", { name: unique("Spare"), borrow: true, lend: hire });
    await update("klass", klass, { needs: [thing, second] });
    const { personId, call } = await someone("Priya");
    const gear = said([thing, "borrow"], [second, "borrow"]);
    await call("my.create", { object: o("booking"), values: { klass, gear } });
    const names = async () => (await loansOf(personId)).map((l) => l.values.name).sort();
    expect(await names()).toEqual(["Harness 1", "Harness 2"]);
    await update("klass", klass, { startsAt: LATER, endsAt: LATER_ENDS });
    expect(await names()).toEqual(["Harness 1", "Harness 2"]);
  });

  it("takes what is bought off the shelf, and puts it back when it is cancelled", async () => {
    const product = await create("product", { name: "Socks", price: 15 });
    await staff("stock.count", { object: o("product"), id: product, counted: true, onHand: 1 });
    const thing = await create("thing", { name: unique("Socks"), must: true, buy: product });
    const klass = await create("klass", {
      name: "Climb",
      startsAt: STARTS,
      endsAt: ENDS,
      needs: [thing],
    });
    const [priya, tom] = [await someone("Priya"), await someone("Tom")];
    const values = { klass, gear: said([thing, "buy"]) };
    const { id } = await priya.call("my.create", { object: o("booking"), values });
    const left = async () =>
      (await staff("stock.get", { object: o("product"), id: product })).available;
    expect(await left()).toBe(0);
    expect(await refusal(tom.call("my.create", { object: o("booking"), values }))).toMatchObject({
      details: { rule: "gear", changed: true },
    });
    await priya.call("my.update", { object: o("booking"), id, values: { state: "cancelled" } });
    expect(await left()).toBe(1);
  });
});
