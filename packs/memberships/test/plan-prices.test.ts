// A plan's prices (stage 151): what members are shown of them, buying one paid upfront, the plan
// editor's save, and the words a price reads in. The host's rules (who may buy which price, what it
// comes to, the contract, the payment day, the move) are tested in
// packages/core/test/plan-prices*.test.ts and apps/runner/test/plan-prices.test.ts.
import { createTestHost, type TestHost } from "@composable-os/sdk/testing";
import { describe, expect, it } from "vitest";
import type { PlanInput, StaffPlan } from "../client/index.ts";
import { cancelWords } from "../client/leaving.ts";
import {
  agesOfForm,
  amountOf,
  blankPlan,
  feesWith,
  formOf,
  hidesPrices,
  inputOf,
  movesToChoices,
  newFee,
  newPrice,
  type PlanForm,
  problemsOf,
  withAges,
  withoutPrice,
  withPrice,
} from "../client/plan-form.ts";
import {
  afterWords,
  agreedWords,
  feeRows,
  leadPrice,
  leadPriceWords,
  lengthWords,
  type PriceLike,
  paymentRows,
  shownPrice,
  thenWords,
  todayWords,
} from "../client/plan-prices.ts";
import memberships from "../index.ts";

const STAFF = { kind: "staff", userId: "usr_admin", name: "Sam" } as const;
const PUBLIC = { kind: "public" } as const;
const KNOWN = {
  knownObjects: [
    "bookings.classtype",
    "bookings.booking",
    "bookings.service",
    "bookings.appointment",
  ],
};
type Values = { id: string } & Record<string, unknown>;

const fortnight = (id: string, amount: number, more: object = {}): Values => ({
  id,
  plan: "plan_full",
  amount,
  unit: "week",
  count: 2,
  lengthUnit: "none",
  length: null,
  shown: "shown",
  ...more,
});

interface Own {
  of: { object: string; id: string };
  field: string;
  location: string;
  value: unknown;
}
const LOCATIONS = [
  { id: "loc_main", name: "Kestrel Lane" },
  { id: "loc_road", name: "Harbour Road" },
];

function hostWith(prices: Values[], plans: Values[] = [], settings: object = {}): TestHost {
  const all = (object: string) => [...(host.records.get(object)?.values() ?? [])];
  const own: Own[] = [];
  const items = (rows: Record<string, unknown>[]) => ({
    items: rows.map((v) => ({ id: String(v.id), values: v })),
    nextCursor: null,
    currency: "AUD",
  });
  const host: TestHost = createTestHost(memberships, {
    validate: KNOWN,
    records: {
      "memberships.plan": [
        { id: "plan_full", title: "Full Gym", per: "week", status: "on_sale", position: 2 },
        ...plans,
      ],
      "memberships.price": prices,
      "memberships.fee": [],
      "memberships.membership": [],
    },
    operations: {
      // As the host's visibility seam answers the public: a hidden price is not there at all.
      // Nothing has a price or an age of its own at a location (stage 168).
      "location.shown": () => ({ items: LOCATIONS, home: null }),
      "location.values.list": () => ({ items: own }),
      "location.values.set": (input) => {
        const { of, field, location, value } = input as unknown as Own;
        const at = own.findIndex((v) => v.of.id === of.id && v.location === location);
        if (at >= 0) own.splice(at, 1);
        if (value !== null) own.push({ of, field, location, value });
        return input;
      },
      "location.values.at": () => ({ location: "loc_main", items: [] }),
      // Nobody is told apart and nothing is on offer (stage 170).
      "person.whoFits": () => ({ personId: null, items: [] }),
      "discount.onSale": () => ({ items: [] }),
      "public.list": (input) =>
        items(
          all(String(input.object)).filter((v) => v.shown !== "hidden" && v.status !== "draft"),
        ),
      "order.settings.get": () => ({ currency: "AUD" }),
      "extensionSettings.list": () => ({
        items: [{ extension: "memberships", values: { leavingOn: false, ...settings } }],
      }),
      "record.groups": () => ({ groups: [{ value: "plan_full", count: 184 }] }),
      "order.start": (input) => ({
        id: "ord_1",
        state: "pending",
        currency: "AUD",
        total: 156000,
        token: input.email ? "tok" : null,
      }),
    },
  });
  return host;
}

const ANYONE = {
  whoCan: [],
  whoAway: null,
  whoPostcodes: null,
  whoProofs: [],
  whoPlans: [],
};
const HIDDEN = { ...ANYONE, whoAfterId: null, shown: false, saleFrom: null, saleTo: null };

interface Shown {
  plans: { id: string; prices: { id: string; next: PriceLike | null }[] }[];
}
const shownBy = async (host: TestHost) =>
  (await host.runTool<Shown>("plans", {}, { caller: PUBLIC })).plans;

describe("what members see", () => {
  it("each plan's prices in the business's order, with the one a short price moves to", async () => {
    const host = hostWith([
      fortnight("p_after", 50, { position: 1 }),
      fortnight("p_start", 14, { position: 0, lengthUnit: "weeks", length: 7, next: "p_after" }),
    ]);
    const [plan] = await shownBy(host);
    expect(plan?.prices.map((p) => [p.id, p.next?.amount ?? null])).toEqual([
      ["p_start", 50],
      ["p_after", null],
    ]);
  });

  it("never a hidden price, nor one that would move to it", async () => {
    const host = hostWith([
      fortnight("p_staff", 40, { shown: "hidden" }),
      fortnight("p_start", 14, { lengthUnit: "weeks", length: 7, next: "p_staff" }),
      fortnight("p_open", 64),
    ]);
    const [plan] = await shownBy(host);
    expect(plan?.prices.map((p) => p.id)).toEqual(["p_open"]);
  });

  it("no price outside its dates", async () => {
    const day = (n: number) => new Date(Date.now() + n * 86_400_000).toISOString();
    const host = hostWith([
      fortnight("p_over", 30, { saleTo: day(-1) }),
      fortnight("p_soon", 31, { saleFrom: day(1) }),
      fortnight("p_now", 32, { saleFrom: day(-1), saleTo: day(1) }),
    ]);
    const [plan] = await shownBy(host);
    expect(plan?.prices.map((p) => p.id)).toEqual(["p_now"]);
  });

  it("the plans in the business's order, and those with none by name", async () => {
    const host = hostWith(
      [],
      [
        { id: "plan_b", title: "Beach", per: "week", status: "on_sale" },
        { id: "plan_a", title: "Arvo", per: "week", status: "on_sale" },
        { id: "plan_1", title: "Zed", per: "week", status: "on_sale", position: 1 },
      ],
    );
    expect((await shownBy(host)).map((p) => p.id)).toEqual([
      "plan_1",
      "plan_full",
      "plan_a",
      "plan_b",
    ]);
  });

  it("buyPlan: an order for the plan at the price chosen, which the host prices", async () => {
    const host = hostWith([fortnight("p_year", 1560, { unit: "once" })]);
    const out = await host.runTool<{ id: string; token: string | null }>(
      "buyPlan",
      { planId: "plan_full", priceId: "p_year", email: "a@b.test" },
      { caller: PUBLIC },
    );
    expect(out).toMatchObject({ id: "ord_1", token: "tok" });
    expect(host.calls.find((c) => c.operation === "order.start")?.input).toEqual({
      lines: [{ object: "memberships.plan", id: "plan_full", quantity: 1, priceId: "p_year" }],
      pay: "full",
      email: "a@b.test",
    });
  });
});

const price = (more: Partial<PlanInput["prices"][number]> = {}) => ({
  amount: 64,
  unit: "week" as const,
  count: 2,
  ...more,
});
const save = (host: TestHost, input: Record<string, unknown>) =>
  host.runTool<{ planId: string; status: string; priceIds: string[] }>("savePlan", input, {
    caller: STAFF,
  });

describe("the plan editor's save", () => {
  it("a new plan goes on sale last, once each of its prices is saved", async () => {
    const host = hostWith([]);
    const out = await save(host, {
      title: "Six week start",
      status: "on_sale",
      prices: [
        price({ amount: 14, lengthUnit: "weeks", length: 7, next: 1 }),
        price({ amount: 50 }),
      ],
    });
    const writes = host.calls.filter((c) => /^record\.(create|update)$/.test(c.operation));
    expect(
      writes.map((c) => {
        const { object, values } = c.input as { object: string; values: Record<string, unknown> };
        return [c.operation, object, values.status ?? values.title];
      }),
    ).toEqual([
      ["record.create", "memberships.plan", "draft"],
      // The price it moves to first, so the short one can name it.
      ["record.create", "memberships.price", "$50 every 2 weeks"],
      ["record.create", "memberships.price", "$14 every 2 weeks, 7 weeks"],
      ["record.update", "memberships.plan", "on_sale"],
    ]);
    const start = host.records.get("memberships.price")?.get(out.priceIds[0] ?? "");
    expect(start).toMatchObject({ plan: out.planId, next: out.priceIds[1], position: 0 });
  });

  it("changes the prices kept, adds the new, and removes the ones left out", async () => {
    const host = hostWith([fortnight("p_a", 64), fortnight("p_b", 54)]);
    const out = await save(host, {
      planId: "plan_full",
      title: "Full Gym",
      status: "on_sale",
      prices: [price({ id: "p_a", amount: 66 }), price({ amount: 27, count: 1 })],
    });
    const kept = [...(host.records.get("memberships.price")?.values() ?? [])];
    expect(kept.map((p) => p.amount)).toEqual([66, 27]);
    expect(out.priceIds[0]).toBe("p_a");
    // On sale already: its status is not written again.
    expect(
      host.calls.filter((c) => (c.input as { values?: { status?: string } }).values?.status),
    ).toEqual([]);
  });

  it("keeps what pausing takes, on the plan and on a price", async () => {
    const host = hostWith([]);
    const pausing = {
      who: "members",
      min: 2,
      max: 6,
      most: 12,
      times: 2,
      notice: 3,
      fee: "week",
      feeAmount: 2.5,
      feeShare: 50,
      adds: true,
    };
    const plan = { title: "Full Gym", status: "on_sale" };
    const out = await save(host, {
      ...plan,
      pausing,
      prices: [price({ pausing: { rule: "own", max: 3, most: null, feeAmount: 0 } })],
    });
    expect(host.records.get("memberships.plan")?.get(out.planId)).toMatchObject({
      pauseWho: "members",
      pauseUnit: "weeks",
      pauseMin: 2,
      pauseMax: 6,
      pauseMost: 12,
      pauseTimes: 2,
      pauseNotice: 3,
      pauseFee: "week",
      pauseFeeAmount: 2.5,
      // The share is not what it costs, so it is not kept.
      pauseFeeShare: null,
      pauseAdds: true,
    });
    expect(host.records.get("memberships.price")?.get(out.priceIds[0] ?? "")).toMatchObject({
      pauseRule: "own",
      pauseMax: 3,
      pauseFeeAmount: 0,
    });
    // Saved with no pausing, only staff pause it.
    await save(host, { ...plan, planId: out.planId, prices: [price({ id: out.priceIds[0] })] });
    expect(host.records.get("memberships.plan")?.get(out.planId)?.pauseWho).toBeNull();
  });

  it.each([
    ["a longest under the shortest", { who: "members", min: 4, max: 2 }, "pause_max"],
    ["a year under the shortest", { who: "members", min: 4, max: 8, most: 2 }, "pause_most"],
    ["a fee with no amount", { who: "members", fee: "once" }, "pause_fee"],
    ["a share of nothing", { who: "members", fee: "share" }, "pause_fee"],
    ["a first time of no length", { who: "members", firstUnit: "months" }, "pause_first"],
  ])("refuses pausing with %s", async (_what, pausing, rule) => {
    const host = hostWith([]);
    await expect(
      save(host, { title: "Full Gym", status: "on_sale", pausing, prices: [price()] }),
    ).rejects.toMatchObject({ code: "invalid_input", details: { rule } });
    expect(host.calls.filter((c) => c.operation.startsWith("record.create"))).toEqual([]);
  });

  it.each([
    ["no price to sell", [], "no_price"],
    ["a contract of no length", [price({ lengthUnit: "months" })], "length"],
    ["upfront for no length", [price({ unit: "once" })], "once"],
    [
      "upfront at $0",
      [price({ unit: "once", amount: 0, lengthUnit: "months", length: 12 })],
      "once",
    ],
    ["moving to itself", [price({ lengthUnit: "weeks", length: 7, next: 0 })], "next"],
    ["moving with no length", [price({ next: 1 }), price()], "next"],
    [
      "moving twice",
      [
        price({ lengthUnit: "weeks", length: 7, next: 1 }),
        price({ lengthUnit: "weeks", length: 7, next: 2 }),
        price(),
      ],
      "next",
    ],
    [
      "moving to a price members cannot see",
      [price({ lengthUnit: "weeks", length: 7, next: 1 }), price({ shown: false })],
      "next_hidden",
    ],
    ["another plan's price", [price({ id: "p_other" })], "not_its_price"],
  ])("refuses %s, and writes nothing", async (_what, prices, rule) => {
    const host = hostWith([]);
    await expect(
      save(host, { planId: "plan_full", title: "Full Gym", status: "on_sale", prices }),
    ).rejects.toMatchObject({ code: "invalid_input", details: { rule } });
    expect(host.calls.filter((c) => /create|update|delete/.test(c.operation))).toEqual([]);
  });

  it("where a plan works and its own prices at a location are saved, and read back", async () => {
    const host = hostWith([]);
    const read = async () =>
      host.runTool<{ plans: StaffPlan[]; locations: { id: string }[] }>(
        "staffPlans",
        {},
        { caller: STAFF },
      );
    const plan = { planId: "plan_full", title: "Full Gym", status: "on_sale" };
    const saved = await save(host, {
      ...plan,
      worksAt: "chosen",
      locations: ["loc_main"],
      prices: [price({ at: [{ location: "loc_road", amount: 54 }] })],
    });
    let out = await read();
    expect(out.locations).toEqual(LOCATIONS);
    expect(out.plans[0]).toMatchObject({
      worksAt: "chosen",
      locations: ["loc_main"],
      prices: [{ amount: 64, at: [{ location: "loc_road", amount: 54 }] }],
    });
    // Left out, as they are; an empty list, the usual price again.
    const id = saved.priceIds[0];
    await save(host, { ...plan, prices: [price({ id })] });
    out = await read();
    expect(out.plans[0]?.prices[0]?.at).toHaveLength(1);
    await save(host, { ...plan, worksAt: "every", prices: [price({ id, at: [] })] });
    out = await read();
    expect(out.plans[0]).toMatchObject({ worksAt: "every", locations: [], prices: [{ at: [] }] });
    await expect(
      save(host, { ...plan, worksAt: "chosen", prices: [price({ id })] }),
    ).rejects.toMatchObject({ details: { rule: "locations" } });
  });

  it("keeps, adds and removes joining fees, each on the plan or one of its prices", async () => {
    const host = hostWith([fortnight("p_a", 50, { lengthUnit: "months", length: 12 })]);
    const all = () => [...(host.records.get("memberships.fee")?.values() ?? [])];
    const first = await save(host, {
      planId: "plan_full",
      title: "Full Gym",
      prices: [price({ id: "p_a", amount: 50 }), price({ amount: 62 })],
      fees: [
        { name: "Joining fee", amount: 75, price: 1 },
        { name: "Key", amount: 89 },
      ],
    });
    expect(all()).toMatchObject([
      { name: "Joining fee", amount: 75, plan: "plan_full", price: first.priceIds[1] },
      { name: "Key", amount: 89, plan: "plan_full", price: null, position: 1 },
    ]);
    const { plans } = await host.runTool<{ plans: StaffPlan[] }>(
      "staffPlans",
      {},
      { caller: STAFF },
    );
    expect(plans[0]?.fees.map((f) => [f.name, f.priceId])).toEqual([
      ["Joining fee", first.priceIds[1]],
      ["Key", null],
    ]);
    const key = plans[0]?.fees[1];
    await save(host, {
      planId: "plan_full",
      title: "Full Gym",
      prices: [price({ id: "p_a", amount: 50 })],
      fees: [{ id: key?.id, name: "Key", amount: 95, at: [{ location: "loc_road", amount: 60 }] }],
    });
    expect(all()).toMatchObject([{ id: key?.id, amount: 95, position: 0 }]);
    // What it is at another location is read back with it.
    const after = await host.runTool<{ plans: StaffPlan[] }>("staffPlans", {}, { caller: STAFF });
    expect(after.plans[0]?.fees).toMatchObject([
      { name: "Key", amount: 95, at: [{ location: "loc_road", amount: 60 }] },
    ]);
  });

  it.each([
    ["with a price that is not in the list", { name: "Key", amount: 5, price: 3 }, "fee_price"],
    ["another plan's fee", { id: "f_other", name: "Key", amount: 5 }, "not_its_fee"],
  ])("refuses a joining fee %s, and writes nothing", async (_what, fee, rule) => {
    const host = hostWith([]);
    await expect(
      save(host, { planId: "plan_full", title: "Full Gym", prices: [price()], fees: [fee] }),
    ).rejects.toMatchObject({ code: "invalid_input", details: { rule } });
    expect(host.calls.filter((c) => /create|update|delete/.test(c.operation))).toEqual([]);
  });

  const year = (more: object = {}) => price({ lengthUnit: "months", length: 12, ...more });

  it("keeps what leaving takes, and tells the editor whether it is switched on", async () => {
    const host = hostWith([], [], { leavingOn: true, coolingOffDays: 10 });
    await save(host, {
      planId: "plan_full",
      title: "Full Gym",
      status: "on_sale",
      noticeCount: 2,
      noticeUnit: "weeks",
      leaveEarly: "amount",
      leaveAmount: 150,
      // Left from another choice: not kept beside a set amount.
      leaveShare: 50,
      leaveReasons: ["Medical", "Moving away"],
      prices: [year({ leaveAmount: 200 }), year({ stops: true }), price()],
      fees: [{ name: "Key", amount: 25, kept: true }],
    });
    expect(host.records.get("memberships.plan")?.get("plan_full")).toMatchObject({
      noticeCount: 2,
      noticeUnit: "weeks",
      leaveEarly: "amount",
      leaveAmount: 150,
      leaveShare: null,
      leaveReasons: "Medical, Moving away",
    });
    const { plans, leaving } = await host.runTool<{
      plans: StaffPlan[];
      leaving: { on: boolean; coolingOffDays: number };
    }>("staffPlans", {}, { caller: STAFF });
    expect(leaving).toEqual({ on: true, coolingOffDays: 10 });
    expect(plans[0]).toMatchObject({
      noticeCount: 2,
      leaveReasons: ["Medical", "Moving away"],
      prices: [
        { leaveAmount: 200, stops: false },
        { leaveAmount: null, stops: true },
        { leaveAmount: null },
      ],
      fees: [{ name: "Key", kept: true }],
    });
  });

  it("a plan with a contract says what leaving costs before it goes on sale, once that is on", async () => {
    const input = { planId: "plan_full", title: "Full Gym", status: "on_sale", prices: [year()] };
    const on = hostWith([], [], { leavingOn: true });
    await expect(save(on, input)).rejects.toMatchObject({ details: { rule: "leave_early" } });
    expect(on.calls.filter((c) => /create|update|delete/.test(c.operation))).toEqual([]);
    await save(on, { ...input, status: "draft" });
    await save(on, { ...input, leaveEarly: "free" });
    // A short price that moves on holds nobody, unless they agree to stay for it.
    const short = price({ lengthUnit: "weeks", length: 7, next: 1 });
    await save(on, { ...input, prices: [short, price()] });
    await expect(
      save(on, { ...input, prices: [{ ...short, contract: true }, price()] }),
    ).rejects.toMatchObject({ details: { rule: "leave_early" } });
    // Off, it sells as it did before there was such a thing.
    await save(hostWith([]), input);
  });

  it.each([
    ["a set amount with none", { leaveEarly: "amount", prices: [year()] }, "leave_amount"],
    ["a share of nothing said", { leaveEarly: "share", prices: [year()] }, "leave_share"],
    ["stopping with no length", { prices: [price({ stops: true })] }, "stops"],
    ["stopping and moving", { prices: [year({ stops: true, next: 1 }), price()] }, "stops"],
  ])("refuses leaving with %s", async (_what, input, rule) => {
    await expect(
      save(hostWith([]), { planId: "plan_full", title: "Full Gym", status: "on_sale", ...input }),
    ).rejects.toMatchObject({ code: "invalid_input", details: { rule } });
  });

  it("staffPlans: every plan with its hidden prices and how many hold it, as it was saved", async () => {
    const host = hostWith([]);
    await save(host, {
      planId: "plan_full",
      title: "Full Gym",
      status: "draft",
      payDay: "shared",
      payWeekday: "4",
      prices: [price({ shown: false })],
    });
    const { plans } = await host.runTool<{ plans: StaffPlan[] }>(
      "staffPlans",
      {},
      { caller: STAFF },
    );
    expect(plans[0]).toMatchObject({
      status: "draft",
      members: 184,
      payDay: "shared",
      payWeekday: "4",
      prices: [{ amount: 64, unit: "week", count: 2, shown: false }],
    });
  });
});

const like = <M extends Partial<PriceLike> & { next?: PriceLike }>(
  amount: number,
  more: M = {} as M,
): PriceLike & { next?: PriceLike } => ({
  amount,
  unit: "week",
  count: 2,
  lengthUnit: "none",
  length: null,
  ...more,
});
const said = (p: PriceLike, as: "weeks" | "always" | "never" = "weeks") => {
  const { amount, per } = shownPrice(p, "AUD", as);
  return `${amount} ${per}`;
};

describe("how a price reads", () => {
  it("by the week when it is paid every 2 to 4 weeks, or as the plan says", () => {
    expect(said(like(64))).toBe("$32 a week");
    expect(said(like(199, { count: 4 }))).toBe("$49.75 a week");
    expect(said(like(65, { unit: "month", count: 1 }))).toBe("$65 a month");
    expect(said(like(65, { unit: "month", count: 1 }), "always")).toBe("$14.95 a week");
    expect(said(like(64), "never")).toBe("$64 every 2 weeks");
    expect(said(like(1560, { unit: "once", count: 1 }), "always")).toBe("$1,560 once");
  });

  it("its length and what comes after", () => {
    expect(lengthWords(like(64))).toBe("No contract");
    expect(lengthWords(like(64, { lengthUnit: "months", length: 12 }))).toBe("12 months");
    expect(lengthWords(like(64, { lengthUnit: "payments", length: 1 }))).toBe("1 payment");
    expect(afterWords(like(64), null, "AUD")).toBe("Cancel any time");
    // Where the plan asks for notice, the row under the price says it (stage 161).
    const asks = (notice: { unit: "weeks" | "payments"; count: number } | null) =>
      afterWords(like(64), null, "AUD", cancelWords({ notice, early: null, reasons: [] }));
    expect(asks(null)).toBe("Cancel any time");
    expect(asks({ unit: "weeks", count: 2 })).toBe("Cancel with 2 weeks' notice");
    expect(asks({ unit: "weeks", count: 1 })).toBe("Cancel with 1 week's notice");
    expect(asks({ unit: "payments", count: 1 })).toBe("Cancel after 1 more payment");
    expect(afterWords(like(54, { lengthUnit: "months", length: 12 }), null, "AUD")).toBe(
      "Then keeps going at the same price",
    );
    expect(afterWords(like(14, { lengthUnit: "weeks", length: 7 }), like(50), "AUD")).toBe(
      "Then $50 every 2 weeks",
    );
  });

  it("in a list, the lowest by the week, never a short or upfront price beside a lasting one", () => {
    const lead = (prices: (PriceLike & { next?: PriceLike })[]) =>
      leadPriceWords(leadPrice(prices, "AUD", "weeks"));
    expect(lead([like(64), like(54, { lengthUnit: "months", length: 12 })])).toBe(
      "From $27 a week",
    );
    expect(lead([like(64)])).toBe("$32 a week");
    expect(lead([like(14, { lengthUnit: "weeks", length: 7, next: like(50) }), like(50)])).toBe(
      "$25 a week",
    );
    expect(lead([like(64), like(620, { unit: "once", lengthUnit: "months", length: 6 })])).toBe(
      "From $32 a week",
    );
    expect(lead([])).toBe("Contact us");
  });

  it("before paying: today, what follows, and each payment of a price that moves", () => {
    const every = { interval: "week" as const, count: 2 };
    const at = (day: string) => `${day}T02:00:00.000Z`;
    expect(
      thenWords({
        currency: "AUD",
        today: 6400,
        fees: [],
        payments: [{ amount: 6400, from: at("2027-02-01"), every, times: null }],
      }),
    ).toBe("then $64 every 2 weeks");
    expect(
      paymentRows({
        currency: "AUD",
        today: 1400,
        fees: [],
        payments: [
          { amount: 1400, from: at("2027-02-01"), every, times: 3 },
          { amount: 700, from: at("2027-03-15"), every, times: 1 },
          { amount: 5000, from: at("2027-03-22"), every, times: null },
        ],
      }).map((r) => r.value),
    ).toEqual(["$14 every 2 weeks", "$7.00", "$50 every 2 weeks"]);
  });

  it("after joining: the contract while it runs, and the price it moves to", () => {
    const sub = {
      currency: "AUD",
      committedUntil: "2028-02-01T02:00:00.000Z",
      movesAt: null,
      movesTo: null,
    };
    expect(agreedWords(sub, Date.parse("2027-02-01"))).toMatch(/^Contract to .*1 Feb 2028\.$/);
    expect(agreedWords(sub, Date.parse("2028-03-01"))).toBeNull();
    expect(
      agreedWords({
        ...sub,
        committedUntil: null,
        movesAt: "2027-03-22T02:00:00.000Z",
        movesTo: { amount: 5000, interval: "week", intervalCount: 2 },
      }),
    ).toMatch(/^Moves to \$50 every 2 weeks on .*22 Mar 2027\.$/);
  });
});

describe("joining fees before paying", () => {
  const every = { interval: "week" as const, count: 2 };
  const at = (day: string) => `${day}T02:00:00.000Z`;
  const quote = (more: Partial<Parameters<typeof todayWords>[0]> = {}) => ({
    currency: "AUD",
    today: 6400,
    fees: [],
    payments: [{ amount: 6400, from: at("2027-02-01"), every, times: null }],
    ...more,
  });

  it("says each fee apart from the plan, and what today comes to", () => {
    expect(todayWords(quote())).toBe("$64.00 today");
    expect(feeRows(quote())).toEqual([]);
    const with2 = quote({
      today: 25_200,
      fees: [
        { name: "Joining fee", amount: 9900 },
        { name: "VIP key", amount: 8900 },
      ],
    });
    expect(todayWords(with2)).toBe("$99.00 joining fee + $89.00 VIP key + $64.00 today");
    expect(feeRows(with2).at(-1)).toEqual({ label: "Total today", value: "$252.00" });
    expect(thenWords(with2)).toBe("then $64 every 2 weeks");
  });

  it("a free trial with a fee: the fee today, and the first payment when it ends", () => {
    const trial = quote({
      today: 9900,
      fees: [{ name: "Joining fee", amount: 9900 }],
      payments: [{ amount: 6400, from: at("2027-02-08"), every, times: null }],
    });
    expect(todayWords(trial)).toBe("$99.00 joining fee today");
    expect(thenWords(trial)).toMatch(/^then \$64 every 2 weeks from .*8 Feb/);
  });
});

describe("what the editor holds", () => {
  const two = (): PlanForm => {
    const form = { ...blankPlan(), title: "Full Gym" };
    const first = { ...form.prices[0], amount: "14" } as PlanForm["prices"][number];
    return { ...form, prices: [first, { ...newPrice([first]), amount: "50" }] };
  };
  const keys = (form: PlanForm) => form.prices.map((p) => p.key) as [string, string];

  it("a new plan starts at every 2 weeks with no contract; the next price at 12 months", () => {
    const form = two();
    expect(form.prices[0]).toMatchObject({ unit: "week", count: 2, lengthUnit: "none" });
    expect(form.prices[1]).toMatchObject({ unit: "week", count: 2, length: 12 });
  });

  it("reads an amount as it is typed", () => {
    expect(["64", "$1,200.50", " 0 ", "sixty", "-4", ""].map(amountOf)).toEqual([
      64,
      1200.5,
      0,
      null,
      null,
      null,
    ]);
  });

  it("a short price names the one it moves to by its place, and loses it with it", () => {
    let form = two();
    const [a, b] = keys(form);
    form = withPrice(form, b, { lengthUnit: "none", length: null });
    form = withPrice(form, a, { lengthUnit: "weeks", length: 7 });
    expect(movesToChoices(form, form.prices[0] as PlanForm["prices"][number])).toHaveLength(1);
    form = withPrice(form, a, { next: b });
    expect(inputOf(form, "on_sale").prices.map((p) => p.next)).toEqual([1, null]);
    // No length, or a price it may not move to: it no longer moves.
    expect(withPrice(form, a, { lengthUnit: "none", length: null }).prices[0]?.next).toBeNull();
    expect(withPrice(form, b, { unit: "once" }).prices[0]?.next).toBeNull();
    expect(withoutPrice(form, b).prices[0]?.next).toBeNull();
  });

  it("a price paid once always has a length", () => {
    const form = two();
    expect(withPrice(form, keys(form)[0], { unit: "once" }).prices[0]).toMatchObject({
      lengthUnit: "months",
      length: 12,
    });
  });

  it("a joining fee goes with every price or one, and leaves with that price", () => {
    const form = two();
    const [a, b] = keys(form);
    const first = { ...newFee([]), amount: "75", price: b };
    const second = { ...newFee([first]), amount: "89" };
    const with2 = { ...form, fees: [first, second] };
    expect([first.name, second.name]).toEqual(["Joining fee", "Key"]);
    expect(feesWith(with2, a).map((f) => f.amount)).toEqual([89]);
    expect(feesWith(with2, b).map((f) => f.amount)).toEqual([75, 89]);
    expect(inputOf(with2, "on_sale").fees).toEqual([
      { name: "Joining fee", amount: 75, at: [], price: 1, kept: false },
      { name: "Key", amount: 89, at: [], price: null, kept: false },
    ]);
    // Left behind, it would be charged with every price.
    expect(withoutPrice(with2, b).fees.map((f) => f.name)).toEqual(["Key"]);
  });

  it("a fee needs a name and an amount before the plan goes on sale", () => {
    const form = { ...two(), fees: [{ ...newFee([]), name: "" }] };
    const key = form.fees[0]?.key ?? "";
    expect(problemsOf(form, false)).toBeNull();
    expect(inputOf(form, "draft").fees).toEqual([]);
    expect(Object.keys(problemsOf(form, true)?.fees[key] ?? {})).toEqual(["name", "amount"]);
  });

  it("asks a draft for its name only, and a plan going on sale for its prices", () => {
    const blank = blankPlan();
    expect(problemsOf(blank, false)?.title).toBeTruthy();
    const named = { ...blank, title: "Full Gym" };
    expect(problemsOf(named, false)).toBeNull();
    expect(inputOf(named, "draft").prices).toEqual([]);
    expect(Object.keys(problemsOf(named, true)?.prices ?? {})).toHaveLength(1);
    expect(problemsOf({ ...named, prices: [] }, true)?.noPrice).toBeTruthy();
    expect(problemsOf(two(), true)).toBeNull();
  });

  it("starts a new plan at 2 weeks' notice, and asks what leaving a contract costs once it is on", () => {
    const form = two();
    expect(inputOf(form, "on_sale")).toMatchObject({ noticeCount: 2, noticeUnit: "weeks" });
    expect(problemsOf(form, true)).toBeNull();
    expect(problemsOf(form, false, true)).toBeNull();
    expect(problemsOf(form, true, true)?.leaveEarly).toBe("Choose what leaving early costs");
    const amount: PlanForm = { ...form, leaveEarly: "amount" };
    const [, contract] = keys(form);
    expect(Object.keys(problemsOf(amount, true)?.amounts ?? {})).toEqual([contract]);
    const priced = withPrice(amount, contract, { leaveAmount: "200" });
    expect(problemsOf(priced, true, true)).toBeNull();
    expect(inputOf(priced, "on_sale").prices.map((p) => p.leaveAmount)).toEqual([null, 200]);
    expect(problemsOf({ ...form, noticeCount: "90", noticeUnit: "weeks" }, false)?.notice).toBe(
      "Give a number, up to about a year",
    );
  });

  it("a long price that moves on is a contract, a short one is not, and stopping moves nowhere", () => {
    const form = two();
    const [a, b] = keys(form);
    const base = withPrice(form, b, { lengthUnit: "none", length: null });
    const long = withPrice(base, a, { lengthUnit: "months", length: 12, next: b });
    expect(long.prices[0]).toMatchObject({ next: b, contract: true });
    const short = withPrice(base, a, { lengthUnit: "weeks", length: 7, next: b });
    expect(short.prices[0]).toMatchObject({ next: b, contract: false });
    const stops = withPrice(long, a, { next: null, stops: true });
    expect(inputOf(stops, "on_sale").prices[0]).toMatchObject({ next: null, stops: true });
    expect(
      afterWords(like(59, { lengthUnit: "months", length: 12, stops: true }), null, "AUD"),
    ).toBe("Then it stops");
  });

  it("says who a plan is for by age, and never keeps an oldest under the youngest", () => {
    const plan = blankPlan();
    expect(agesOfForm(plan)).toBeNull();
    const kids = withAges(withAges(plan, { agesFrom: "6" }), { agesTo: "12" });
    expect(agesOfForm(kids)).toBe("Ages 6 to 12");
    expect(inputOf({ ...kids, title: "Kids" }, "draft")).toMatchObject({
      agesFrom: 6,
      agesTo: 12,
      agesIn: "years",
    });
    expect(agesOfForm(withAges(kids, { agesFrom: "16" }))).toBe("16 and over");
    expect(agesOfForm(withAges(kids, { agesTo: "3" }))).toBe("3 and under");
  });

  it("chosen locations need one chosen, and a location's own price an amount", () => {
    const form = two();
    expect(problemsOf({ ...form, worksAt: "chosen" }, false)?.locations).toBeTruthy();
    const [a] = keys(form);
    const at = (typed: string) => withPrice(form, a, { at: { loc_road: typed } });
    expect(Object.keys(problemsOf(at(""), true)?.prices ?? {})).toEqual([a]);
    expect(inputOf(at("12"), "on_sale").prices[0]?.at).toEqual([
      { location: "loc_road", amount: 12 },
    ]);
  });

  it("gives back a plan it read as it was", () => {
    const plan: StaffPlan = {
      id: "plan_full",
      status: "on_sale",
      members: 3,
      title: "Full Gym",
      summary: null,
      description: null,
      group: "Adults",
      covers: ["classes", "sessions"],
      uses: 3,
      per: "month",
      classTypes: ["ct"],
      services: ["sv"],
      sessionUses: 2,
      makeUps: false,
      includesOnline: true,
      comesWith: ["pt"],
      comesWithThing: "A T-shirt",
      trialDays: 7,
      payDay: "shared",
      payWeekday: "4",
      payDate: 1,
      payFirst: "full",
      showAs: "never",
      agesFrom: 6,
      agesTo: 12,
      agesIn: "years",
      noticeCount: 10,
      noticeUnit: "days",
      leaveEarly: "amount",
      leaveAmount: null,
      leaveShare: null,
      leaveReasons: ["Medical", "Moving away"],
      pausing: {
        who: "ask",
        unit: "months",
        min: 2,
        max: 9,
        step: null,
        mostIn: "rolling",
        most: null,
        times: 1,
        notice: 14,
        fee: "share",
        feeAmount: null,
        feeShare: 25,
        starts: "payment",
        firstUnit: "contract",
        first: null,
        adds: false,
      },
      worksAt: "chosen",
      locations: ["loc_main"],
      ...ANYONE,
      tooOld: "move",
      tooOldPlan: "plan_teens",
      tooOldPrice: "price_teens",
      needs: {
        match: "all",
        under: 17,
        items: [{ of: "levels.skill", id: "skl_1" }],
      },
      prices: [
        {
          id: "a",
          nextId: "b",
          ...HIDDEN,
          at: [{ location: "loc_road", amount: 12 }],
          ...like(14.5, { lengthUnit: "months", length: 12 }),
          contract: true,
          stops: false,
          leaveAmount: 200,
          pausing: { rule: "own", max: 3, most: null, feeAmount: 0 },
        },
        {
          id: "b",
          nextId: null,
          ...HIDDEN,
          at: [],
          ...like(0),
          contract: false,
          stops: false,
          leaveAmount: null,
          pausing: { rule: "same", max: null, most: null, feeAmount: null },
        },
      ],
      fees: [
        { id: "f", name: "Joining fee", amount: 75, at: [], priceId: "b", kept: true },
        { id: "g", name: "Key", amount: 89.5, at: [], priceId: null, kept: false },
      ],
    };
    const { id, members: _m, prices, fees, ...fields } = plan;
    expect(inputOf(formOf(plan), "on_sale")).toEqual({
      ...fields,
      planId: id,
      prices: prices.map(({ nextId, whoAfterId, saleFrom: _f, saleTo: _t, ...p }) => ({
        ...p,
        whoAfter: whoAfterId,
        next: nextId ? 1 : null,
      })),
      fees: fees.map(({ priceId, ...f }) => ({ ...f, price: priceId ? 1 : null })),
    });
    expect(hidesPrices(formOf(plan))).toBe(true);
  });
});
