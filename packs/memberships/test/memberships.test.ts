// The Memberships pack against the SDK's test host: the manifest passes the contract (a plan whose
// subscription grants a membership, a pass type that grants a pass with an expiry and an intro
// offer once per person, both holders of an allowance spent by stage 31's bookings), and every
// tool asks the host what it should and passes on what the host answered. The host's rules (the
// grant following its subscription, the pass's uses and expiry, one intro offer per person, the
// spend refused past the limit) are tested against the real host in
// apps/runner/test/memberships.test.ts and packages/core/test/memberships-platform.test.ts.
import { checkGrant } from "@composable-os/sdk";
import { createTestHost, type TestHost } from "@composable-os/sdk/testing";
import { describe, expect, it } from "vitest";
import {
  allowsWords,
  type CoolingOffStatus,
  canChangePlan,
  changeRefusalWords,
  changeWords,
  coolingOffWords,
  coolOffProgressWords,
  coolOffRefusalWords,
  type Holding,
  leftWords,
  localDay,
  type MembershipSubscription,
  type PassType,
  refusalWords,
  subscriptionStatus,
  worksWhere,
} from "../client/index.ts";
import memberships from "../index.ts";

const STAFF = { kind: "staff", userId: "usr_admin", name: "Sam" } as const;
const MEMBER = { kind: "customer", customerId: "cus_1", personId: "per_member" } as const;
const PUBLIC = { kind: "public" } as const;
const KNOWN = {
  knownObjects: [
    "bookings.classtype",
    "bookings.booking",
    "bookings.service",
    "bookings.appointment",
    "bookings.room",
    "bookings.roombooking",
  ],
};

const MAIN = { id: "loc_main", name: "Kestrel Lane" };
const HARBOUR = { id: "loc_harbour", name: "Harbour Road" };
function hostWith(locations = [MAIN]): TestHost {
  const host: TestHost = createTestHost(memberships, {
    validate: KNOWN,
    records: {
      "memberships.plan": [
        {
          id: "rec_plan",
          title: "Three a week",
          uses: 3,
          per: "week",
          classTypes: ["rec_ct"],
          weekdays: [],
          trialDays: 7,
          status: "on_sale",
        },
      ],
      "memberships.price": [
        { id: "rec_price", plan: "rec_plan", amount: 45, unit: "month", count: 1 },
      ],
      "memberships.passtype": [
        {
          id: "rec_pack",
          title: "Ten classes",
          price: 200,
          uses: 10,
          validDays: 90,
          classTypes: [],
          weekdays: ["1", "2"],
          fromMinute: 540,
          untilMinute: 960,
          status: "on_sale",
        },
        {
          id: "rec_intro",
          title: "Intro week",
          price: 20,
          uses: 3,
          validDays: 7,
          onePerPerson: true,
          status: "on_sale",
        },
      ],
      "memberships.membership": [
        {
          id: "rec_m",
          title: "Three a week",
          person: "per_member",
          uses: 3,
          per: "week",
          status: "active",
          from: "2026-11-01T00:00:00.000Z",
        },
      ],
      "memberships.pass": [
        {
          id: "rec_p",
          title: "Ten classes",
          person: "per_member",
          uses: 10,
          status: "active",
          source: "purchase",
          until: "2027-02-01T00:00:00.000Z",
        },
        {
          id: "rec_given",
          title: "Ten classes",
          person: "per_member",
          uses: 2,
          status: "active",
          source: "staff",
        },
      ],
    },
    operations: {
      // Nothing has a price or an age of its own at a location (stage 168).
      "location.values.at": () => ({ location: "loc_main", items: [] }),
      "location.shown": () => ({ items: locations, home: null }),
      // Nobody is told apart and nothing is on offer (stage 170).
      "person.whoFits": () => ({ personId: null, items: [] }),
      "discount.onSale": () => ({ items: [] }),
      "public.list": (input) => ({
        items: [...(host.records.get(String(input.object))?.values() ?? [])].map((v) => ({
          id: v.id,
          values: v,
        })),
        nextCursor: null,
        currency: "AUD",
      }),
      // A customer's own: the test host's record store holds only the member's.
      "my.list": (input) => ({
        items: [...(host.records.get(String(input.object))?.values() ?? [])].map((v) => ({
          id: v.id,
          values: v,
        })),
        nextCursor: null,
      }),
      // The member, as the host says (ADR 0540): their own holdings unless they name a child.
      "me.family": () => ({
        self: { personId: "per_member", name: "Member" },
        dependants: [],
        guardians: [],
      }),
      // The host's count for every holding of an object in one call; the staff-given pass is
      // live in its terms and still cannot pay now (it has not started): payable false.
      "allowance.list": (input) => ({
        items: (input.ids as string[]).map((id) => ({
          object: input.object,
          id,
          live: true,
          payable: id !== "rec_given",
          at: "2026-11-24T00:00:00.000Z",
          period:
            input.object === "memberships.membership"
              ? {
                  key: "week:2026-11-23",
                  startsAt: "2026-11-22T13:00:00.000Z",
                  endsAt: "2026-11-29T13:00:00.000Z",
                  used: 1,
                  left: 2,
                }
              : {
                  key: "total",
                  startsAt: "x",
                  endsAt: "y",
                  used: 4,
                  left: id === "rec_given" ? 0 : 6,
                },
        })),
      }),
      "order.start": (input) => ({
        id: "ord_1",
        state: "pending",
        currency: "AUD",
        total: 20000,
        token: input.email ? "tok" : null,
        lines: input.lines,
      }),
    },
  });
  return host;
}

describe("the manifest", () => {
  it("passes the contract, requires Bookings only, and declares what the host enforces", () => {
    const host = createTestHost(memberships, { validate: KNOWN });
    expect(host.issues).toEqual([]);
    // Its class types and services are Bookings' (stage 78, ADR 0980): no Programs.
    expect(host.manifest.requires).toEqual(["bookings"]);
    const { plan, membership, passtype, pass } = host.manifest.objects as Record<
      string,
      // biome-ignore lint/suspicious/noExplicitAny: reading the declaration's shape in a test.
      any
    >;
    // A subscription to a plan grants a membership that follows it (ADR 0510).
    expect(plan.sellable.recurring.grants.object).toBe("membership");
    expect(plan.sellable.recurring.grants.set.person).toBe("subscription.holder");
    expect(plan.sellable.recurring.grants.until).toBe("until");
    // Empty uses is unlimited: a membership, or a day pass with days alone (stage 182).
    expect(membership.allowance.holds.emptyIsUnlimited).toBe(true);
    expect(pass.allowance.holds.emptyIsUnlimited).toBe(true);
    expect(membership.allowance.holds.live).toEqual(["trialing", "active", "past_due"]);
    // A pass's expiry is the host's, from the pass type's days (ADR 0511), and the intro offer is
    // one per person (ADR 0512).
    expect(passtype.sellable.grants.valid).toEqual({
      from: "from",
      until: "until",
      days: "item.validDays",
      // What starts its days, by when, and the day its buyer picks (stage 182, ADR 2420).
      starts: "item.startsOn",
      startWithin: "item.startWithinMonths",
      firstDay: "item.firstDayAhead",
    });
    expect(passtype.sellable.onePerPerson).toBe("onePerPerson");
    // Stage 31's booking spends them, by class type and the local weekday and minute, unless the
    // holder pays for sessions only; stage 49's appointment only when it pays for sessions (an
    // empty "pays for" allows none: ADR 0764), by the service and the local weekday and minute.
    for (const holder of [membership, pass]) {
      const [classes, sessions] = holder.allowance.holds.spendsOn;
      expect(classes.object).toBe("bookings.booking");
      expect(classes.when).toEqual([
        { value: "classes", in: "covers" },
        // Where the plan works (ADR 2281).
        { field: "location", worksAt: true },
        { field: "classType", in: "classTypes" },
        { field: "weekday", in: "weekdays" },
        { field: "minute", atLeast: "fromMinute" },
        { field: "minute", below: "untilMinute" },
      ]);
      expect(sessions.object).toBe("bookings.appointment");
      expect(sessions.when).toEqual([
        { value: "sessions", in: "covers", empty: "none" },
        { field: "placeId", worksAt: true },
        { field: "serviceId", in: "services" },
        { field: "weekday", in: "weekdays" },
        { field: "minute", atLeast: "fromMinute" },
        { field: "minute", below: "untilMinute" },
      ]);
    }
    // What they pay for is copied from the plan or the pass type when it is granted.
    for (const set of [plan.sellable.recurring.grants.set, passtype.sellable.grants.set]) {
      expect(set).toMatchObject({ covers: "item.covers", services: "item.services" });
    }
    // No term of what a member holds is writable by anyone but the host and this pack's tools.
    for (const holder of [membership, pass]) {
      for (const [name, field] of Object.entries(
        holder.fields as Record<string, { readOnly?: boolean }>,
      )) {
        if (name !== "status") expect(field.readOnly, name).toBe(true);
      }
      expect(holder.customer.write).toEqual([]);
    }
    // Giving and voiding a pass by hand: a person only, with the pack's grantable permission.
    expect(host.manifest.tools?.givePass?.humanOnly).toBe(true);
    expect(host.manifest.tools?.voidPass?.humanOnly).toBe(true);
    expect(host.manifest.tools?.givePass?.permission).toBe("memberships:passes");
    expect(host.manifest.grantable).toEqual(["memberships:passes", "memberships:plans"]);
    // Voiding is the host's (a refund) or voidPass's, never another staff write (review 2).
    expect(pass.states.moves).toEqual([
      { from: "active", to: "void", by: ["host"], tools: ["voidPass"], final: true },
    ]);
    // A plan names its period: empty is not "in all" (review 5).
    expect(plan.fields.per.required).toBe(true);
  });

  it("grants record and my operations by object only: its own objects, never another's", () => {
    const { permissions } = createTestHost(memberships).manifest;
    expect(permissions.operations).toEqual([
      "public.list",
      "order.settings.get",
      "settings.timezone",
      "extensionSettings.list",
      "allowance.list",
      "person.agesFit",
      "location.values.at",
      "location.shown",
      "location.values.list",
      "location.values.set",
      "person.whoFits",
      "discount.onSale",
      "needs.check",
      "needs.choices",
      "order.start",
      "order.takeFree",
      "me.family",
    ]);
    const write = (object: string) =>
      checkGrant("memberships", permissions, { operation: "record.create", risk: "write", object });
    expect(write("memberships.pass").ok).toBe(true);
    expect(write("bookings.booking").ok).toBe(false);
    expect(write("person").ok).toBe(false);
  });
});

describe("the tools", () => {
  it("plans: the plans on sale with the host's prices and currency", async () => {
    const host = hostWith();
    const out = await host.runTool<{
      plans: { id: string; uses: number; per: string }[];
      currency: string;
    }>("plans", {}, { caller: PUBLIC });
    expect(out.plans).toEqual([
      expect.objectContaining({
        id: "rec_plan",
        uses: 3,
        per: "week",
        trialDays: 7,
        prices: [
          {
            id: "rec_price",
            amount: 45,
            unit: "month",
            count: 1,
            lengthUnit: "none",
            length: null,
            next: null,
            contract: false,
            stops: false,
            who: { words: null, fits: true, needs: null, proofs: [] },
            offer: null,
          },
        ],
      }),
    ]);
    expect(out.currency).toBe("AUD");
    expect(host.calls.map((c) => c.operation)).toEqual([
      "public.list",
      "public.list",
      // The plan, its price, and the offers on both (stage 170).
      "person.whoFits",
      "person.whoFits",
      "discount.onSale",
      // What differs where they would join (stage 168).
      "location.values.at",
      "location.values.at",
      "location.shown",
    ]);
  });

  it("passTypes: the passes on sale, the intro offer marked", async () => {
    const host = hostWith();
    const out = await host.runTool<{ passTypes: { id: string; onePerPerson: boolean }[] }>(
      "passTypes",
      {},
      { caller: PUBLIC },
    );
    expect(out.passTypes.map((p) => [p.id, p.onePerPerson])).toEqual([
      ["rec_pack", false],
      ["rec_intro", true],
    ]);
  });

  it("buy: starts an order for one pass, a guest with their email; the host prices it", async () => {
    const host = hostWith();
    const out = await host.runTool<{ id: string; token: string | null }>(
      "buy",
      { passTypeId: "rec_pack", email: "a@b.test" },
      { caller: PUBLIC },
    );
    expect(out).toEqual(expect.objectContaining({ id: "ord_1", token: "tok" }));
    expect(host.calls.find((c) => c.operation === "order.start")?.input).toEqual({
      lines: [{ object: "memberships.passtype", id: "rec_pack", quantity: 1 }],
      pay: "full",
      email: "a@b.test",
    });
  });

  it("mine: the member's own holdings, with the host's count of what is left", async () => {
    const host = hostWith();
    const out = await host.runTool<{ holdings: Holding[] }>("mine", {}, { caller: MEMBER });
    const membership = out.holdings.find((h) => h.kind === "membership");
    expect(membership?.period?.left).toBe(2);
    expect(membership && leftWords(membership)).toBe("2 of 3 left this week");
    const pass = out.holdings.find((h) => h.id === "rec_p");
    expect(pass && leftWords(pass)).toBe("6 of 10 left");
    // One call per object, not one per holding (review 10).
    expect(host.calls.filter((c) => c.operation === "allowance.list")).toHaveLength(2);
    // Live is "can pay for a class now", the host's answer, not the record's state (review 6).
    expect(out.holdings.find((h) => h.id === "rec_given")?.live).toBe(false);
    expect(out.holdings.find((h) => h.id === "rec_p")?.live).toBe(true);
    expect(host.calls.filter((c) => c.operation === "my.list")).toHaveLength(2);
  });

  it("a pass says where it works once the business has more than one location", async () => {
    type Passes = { passTypes: PassType[] };
    const one = await hostWith().runTool<Passes>("passTypes", {}, { caller: PUBLIC });
    expect(one.passTypes.map((p) => worksWhere(p))).toEqual([null, null]);
    const host = hostWith([MAIN, HARBOUR]);
    Object.assign(host.records.get("memberships.passtype")?.get("rec_pack") ?? {}, {
      worksAt: "chosen",
      locations: ["loc_harbour", "loc_main"],
    });
    Object.assign(host.records.get("memberships.pass")?.get("rec_p") ?? {}, { worksAt: "home" });
    const two = await host.runTool<Passes>("passTypes", {}, { caller: PUBLIC });
    expect(two.passTypes.map((p) => worksWhere(p))).toEqual([
      "Kestrel Lane and Harbour Road",
      "All locations",
    ]);
    const { holdings } = await host.runTool<{ holdings: Holding[] }>(
      "mine",
      {},
      { caller: MEMBER },
    );
    const pass = holdings.find((h) => h.id === "rec_p");
    expect(pass && worksWhere(pass)).toBe("Your location");
    expect(pass && worksWhere(pass, "Home location")).toBe("Home location");
  });

  it("holdings: staff read one person's holdings", async () => {
    const host = hostWith();
    const out = await host.runTool<{ holdings: Holding[] }>(
      "holdings",
      { personId: "per_member" },
      { caller: STAFF },
    );
    expect(out.holdings).toHaveLength(3);
    const list = host.calls.find((c) => c.operation === "record.list");
    expect(list?.input).toEqual(
      expect.objectContaining({ filter: { field: "person", op: "eq", value: "per_member" } }),
    );
  });

  it("givePass: a pass from the pass type's terms, given by staff, with who and why", async () => {
    const host = hostWith();
    const out = await host.runTool<{ passId: string; source: string }>(
      "givePass",
      { personId: "per_member", passTypeId: "rec_pack", reason: "Sorry for the cancelled class" },
      { caller: STAFF },
    );
    expect(out.source).toBe("staff");
    const created = host.calls.find((c) => c.operation === "record.create")?.input as {
      values: Record<string, unknown>;
    };
    expect(created.values).toEqual(
      expect.objectContaining({
        person: "per_member",
        passtype: "rec_pack",
        uses: 10,
        weekdays: ["1", "2"],
        fromMinute: 540,
        source: "staff",
        reason: "Sorry for the cancelled class (Sam)",
      }),
    );
    // Its dates are the host's (local days, as a pass bought), never the tool's (review 8).
    expect(created.values).not.toHaveProperty("until");
    expect(created.values).not.toHaveProperty("from");
    // Never more classes than the pass type gives.
    await expect(
      host.runTool(
        "givePass",
        { personId: "per_member", passTypeId: "rec_pack", reason: "Too many", uses: 11 },
        { caller: STAFF },
      ),
    ).rejects.toMatchObject({ code: "invalid_input" });
  });

  it("voidPass: voids a pass staff gave, from a current read; a bought one is refused", async () => {
    const host = hostWith();
    await host.runTool(
      "voidPass",
      { passId: "rec_given", reason: "Given in error" },
      { caller: STAFF },
    );
    expect(host.calls.find((c) => c.operation === "record.update")?.input).toEqual(
      expect.objectContaining({
        values: { status: "void", reason: "Given in error (Sam)" },
        from: "active",
      }),
    );
    await expect(
      host.runTool("voidPass", { passId: "rec_p", reason: "Given in error" }, { caller: STAFF }),
    ).rejects.toMatchObject({ code: "invalid_input" });
  });
});

describe("display helpers", () => {
  it("say what a plan allows and why the host refused a pass, in words", () => {
    expect(
      allowsWords({
        uses: 3,
        per: "week",
        weekdays: ["1", "3"],
        fromMinute: 540,
        untilMinute: 960,
      }),
    ).toBe("3 classes a week · Mon, Wed · from 9:00 am before 4:00 pm");
    expect(
      allowsWords({ uses: null, per: "week", weekdays: [], fromMinute: null, untilMinute: null }),
    ).toBe("Unlimited classes");
    expect(refusalWords({ rule: "once_per_person", reason: "used" })).toContain("had yours");
    expect(refusalWords({ rule: "once_per_person", reason: "sign_in" })).toContain("sign in");
    expect(
      subscriptionStatus({
        id: "s",
        state: "active",
        planObject: "memberships.plan",
        planId: "p",
        planTitle: "x",
        amount: 4500,
        currency: "AUD",
        interval: "month",
        intervalCount: 1,
        priceId: null,
        committedUntil: null,
        movesAt: null,
        movesTo: null,
        trialEnd: null,
        currentPeriodEnd: "2026-12-24T00:00:00.000Z",
        cancelAtPeriodEnd: true,
        cancelAt: null,
        endedAt: null,
        actionUrl: null,
        createdAt: "x",
      }),
    ).toContain("then it ends");
  });
});

describe("plan changes, pauses and the dashboard (stage 32b, ADRs 0530 to 0532)", () => {
  const sub = (over: Partial<MembershipSubscription> = {}): MembershipSubscription => ({
    id: "s",
    state: "active",
    planObject: "memberships.plan",
    planId: "p",
    planTitle: "Three a week",
    amount: 3000,
    currency: "AUD",
    interval: "month",
    intervalCount: 1,
    priceId: null,
    committedUntil: null,
    movesAt: null,
    movesTo: null,
    trialEnd: null,
    currentPeriodEnd: "2026-12-24T00:00:00.000Z",
    cancelAtPeriodEnd: false,
    cancelAt: null,
    endedAt: null,
    actionUrl: null,
    createdAt: "x",
    change: null,
    ...over,
  });
  const change = (over: Partial<NonNullable<MembershipSubscription["change"]>>) => ({
    id: "sbc_1",
    kind: "downgrade" as const,
    state: "waiting" as const,
    toPlanId: "q",
    toPlanTitle: "One a week",
    toAmount: 1500,
    pauseFrom: null,
    pauseUntil: null,
    effectiveAt: "2026-12-24T00:00:00.000Z",
    requestedAt: "2026-11-22T00:00:00.000Z",
    ...over,
  });

  it("declares the plan's pause bounds and ships the Memberships dashboard and views", () => {
    const host = createTestHost(memberships, { validate: KNOWN });
    expect(host.issues).toEqual([]);
    // biome-ignore lint/suspicious/noExplicitAny: reading the declaration's shape in a test.
    const plan = (host.manifest.objects as Record<string, any>).plan;
    expect(plan.sellable.recurring.pause).toEqual({
      minDays: "pauseMinDays",
      maxDays: "pauseMaxDays",
    });
    const dashboard = host.manifest.dashboards.memberships;
    expect(dashboard?.widgets.map((w) => w.id)).toEqual([
      "active",
      "trialing",
      "paused",
      "failing",
      "trials-ended",
      "trials-paid",
      "revenue",
      "uses",
      "revenue-by-month",
      "cancellations-by-month",
      "uses-by-week",
      "failing-members",
    ]);
    expect(Object.keys(host.manifest.views)).toEqual(
      expect.arrayContaining(["paused", "passesExpiringThisWeek"]),
    );
  });

  it("say what waits on a subscription and whether its plan may be changed, in words", () => {
    expect(changeWords(sub())).toBeNull();
    expect(changeWords(sub({ change: change({}) }))).toMatch(/^Changes to One a week on /);
    expect(
      changeWords(
        sub({ change: change({ kind: "upgrade", state: "requested", effectiveAt: null }) }),
      ),
    ).toContain("once its charge is paid");
    expect(changeWords(sub({ change: change({ kind: "upgrade", state: "lapsed" }) }))).toContain(
      "was not paid",
    );
    expect(canChangePlan(sub())).toBe(true);
    expect(canChangePlan(sub({ change: change({}) }))).toBe(false);
    expect(canChangePlan(sub({ cancelAtPeriodEnd: true }))).toBe(false);
    expect(canChangePlan(sub({ state: "paused" }))).toBe(false);
    expect(
      subscriptionStatus(
        sub({
          state: "paused",
          change: change({
            kind: "pause",
            state: "applied",
            pauseUntil: "2027-01-10T00:00:00.000Z",
          }),
        }),
      ),
    ).toContain("Paused until");
    expect(changeRefusalWords({ rule: "change_open" })).toContain("already waiting");
  });

  it("declares cooling off: the business's days, off until a person sets them (ADR 0647)", () => {
    const host = createTestHost(memberships, { validate: KNOWN });
    expect(host.issues).toEqual([]);
    // biome-ignore lint/suspicious/noExplicitAny: reading the declaration's shape in a test.
    const objects = host.manifest.objects as Record<string, any>;
    expect(objects.plan.sellable.recurring.coolingOff).toEqual({ setting: "coolingOffDays" });
    expect(host.manifest.settings.coolingOffDays).toMatchObject({
      type: "number",
      default: 0,
      min: 0,
      max: 30,
      personApproves: true,
    });
    // A pass is never covered (decision 17): only the plan declares it.
    expect(objects.passtype.sellable.recurring).toBeUndefined();
  });

  it("says what the host answered about cooling off, in words, never working the window out", () => {
    const base: CoolingOffStatus = {
      subscriptionId: "sbs_1",
      offered: true,
      why: null,
      days: 14,
      until: "2026-10-12",
      endsAt: "2026-10-12T13:00:00.000Z",
      refund: 4450,
      kept: 0,
      currency: "AUD",
      coolOff: null,
    };
    // A local day is shown as the host gave it, in any reader's zone.
    expect(localDay("2026-10-12")).toMatch(/12/);
    expect(coolingOffWords(base)).toMatch(/^You can cancel for a full refund until the end of /);
    expect(coolingOffWords({ ...base, offered: false, why: "window_passed" })).toBeNull();
    const ended: CoolingOffStatus = {
      ...base,
      offered: false,
      coolOff: {
        state: "ended",
        asked: "sent",
        askedBy: "payer",
        askedAt: "2026-10-11T00:00:00.000Z",
        deadline: "2026-10-18T00:00:00.000Z",
        endedAt: "2026-10-11T00:01:00.000Z",
        finished: false,
        finishing: null,
        waiting: false,
        lapsedBecause: null,
        askAgain: false,
        open: false,
        staffTold: false,
        paid: 4450,
        refunded: 0,
        refunds: "waiting",
      },
    };
    const own = ended.coolOff as NonNullable<CoolingOffStatus["coolOff"]>;
    expect(coolOffProgressWords(ended)).toContain("A full refund of");
    expect(coolOffProgressWords(ended, { amounts: false })).not.toMatch(/[0-9]/);
    expect(
      coolOffProgressWords({ ...ended, coolOff: { ...own, refunds: "refunded", refunded: 4450 } }),
    ).toContain("refunded");
    expect(
      coolOffProgressWords({ ...ended, coolOff: { ...own, state: "asked", asked: "unknown" } }),
    ).toContain("not heard back");
    // Never says the business was told unless the host says a notice was written.
    expect(
      coolOffProgressWords({ ...ended, coolOff: { ...own, state: "asked", asked: null } }),
    ).not.toContain("has been told");
    expect(
      coolOffProgressWords({
        ...ended,
        coolOff: { ...own, state: "asked", asked: "unknown", staffTold: true },
      }),
    ).toContain("has been told");
    expect(coolOffProgressWords({ ...ended, coolOff: { ...own, state: "lapsed" } })).toContain(
      "cancel it as usual",
    );
    expect(coolOffRefusalWords({ rule: "cooling_off", reason: "window_passed" })).toContain(
      "has ended",
    );
    expect(coolOffRefusalWords({ rule: "cooling_off", reason: "used" })).toContain(
      "once per member",
    );
    expect(coolOffRefusalWords({ rule: "provider_refused" })).toContain("nothing changed");
  });
});
