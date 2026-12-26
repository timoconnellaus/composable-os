// When and how much people can book (stage 153), in the pack's words: the sentence for each
// refusal, what staff read before they book somebody past a rule, and when booking opens on the
// timetable. The rules themselves are the host's (packages/core/test/booking-rules.test.ts, and
// this pack in the real host in apps/runner/test/bookings-rules.test.ts).
import { createTestHost, ExtensionToolError } from "@composable-os/sdk/testing";
import { describe, expect, it } from "vitest";
import { opensLabel } from "../client/index.ts";
import bookings from "../index.ts";
import { RULE_CODES } from "../rules.ts";

const STAFF = { kind: "staff", userId: "usr_desk", name: "Desk" } as const;
const PRIYA = { kind: "customer", customerId: "cus_1", personId: "per_priya" } as const;
const PUBLIC = { kind: "public" } as const;

// Thursday 4 February 2027, 6:00 pm in Sydney.
const CLASS = {
  id: "cls_1",
  title: "Strength",
  classType: "ct_strength",
  startsAt: "2027-02-04T07:00:00.000Z",
  endsAt: "2027-02-04T08:00:00.000Z",
  timezone: "Australia/Sydney",
  state: "scheduled",
};
const OPENS = "2027-01-27T21:00:00.000Z"; // Thursday 28 January, 8:00 am in Sydney

const plan = (id: string, values: Record<string, unknown>) => ({
  id,
  values: { title: id, uses: null, per: "week", classTypes: [], weekdays: [], ...values },
});
const PLANS = [
  plan("Unlimited", { uses: null }),
  plan("Four", { uses: 4 }),
  plan("Three", { uses: 3 }),
  plan("Monthly", { uses: 12, per: "month" }),
  plan("Yoga only", { uses: 5, classTypes: ["ct_yoga"] }),
  plan("Mornings", { uses: 5, untilMinute: 720 }),
  plan("Weekends", { uses: 5, weekdays: ["sat", "sun"] }),
  plan("One to one", { uses: 5, covers: ["sessions"] }),
];

type Fakes = Record<string, (input: Record<string, unknown>) => unknown>;

const refuse =
  (rule: string, extra: Record<string, unknown> = {}) =>
  () => {
    throw new ExtensionToolError("conflict", `Refused: ${rule}`, { rule, ...extra });
  };

const entry = (more: Record<string, unknown> = {}) => ({
  id: "cls_1",
  opensAt: "2020-01-01T00:00:00.000Z",
  closesAt: CLASS.startsAt,
  opens: { holds: false, days: 7, holderDays: 7 },
  limits: [],
  ...more,
});

function host(operations: Fakes = {}, plans: unknown[] = PLANS) {
  const { id, ...values } = CLASS;
  return createTestHost(bookings, {
    records: {
      "bookings.class": [CLASS, { ...CLASS, id: "cls_2" }],
      "bookings.booking": [{ id: "bkg_1", class: "cls_2", person: "per_priya", state: "booked" }],
      person: [{ id: "per_priya", displayName: "Priya Nair" }],
    },
    operations: {
      "public.get": () => ({ id, values }),
      "public.list": (input) => ({ items: input.object === "memberships.plan" ? plans : [] }),
      "capacity.get": () => ({ status: "available", available: 4, places: 14 }),
      "capacity.entry": () => ({ entries: [entry()] }),
      // Nobody is on hold.
      "person.may": () => ({ items: [{ personId: "per_priya", book: true }] }),
      ...operations,
    },
  });
}

const refused = async (rule: string, extra: Record<string, unknown> = {}, more: Fakes = {}) =>
  host({ "my.create": refuse(rule, extra), ...more }).runTool<Record<string, unknown>>(
    "book",
    { classId: "cls_1", waitlist: false },
    { caller: PRIYA },
  );

const SPIN = {
  id: "bkg_9",
  title: "Spin",
  startsAt: "2027-02-04T07:15:00.000Z",
  endsAt: "2027-02-04T08:00:00.000Z",
};

describe("a refusal has its own code and a sentence that says what to do", () => {
  it.each([
    [
      "limit_at_once",
      { most: 4, count: 4 },
      "most_at_once",
      "You have 4 classes booked, the most at once. Cancel one to book this.",
    ],
    [
      "limit_at_once",
      { most: 4, count: 5 },
      "most_at_once",
      "You have 5 classes booked, and the most at once is 4. Cancel one to book this.",
    ],
    [
      "limit_in_day",
      { most: 1, count: 1 },
      "most_in_day",
      "You have 1 class that day, the most in a day. Cancel one to book this.",
    ],
    [
      "limit_overlap",
      { most: 1, count: 1, other: SPIN },
      "overlap",
      "You're in Spin at the same time.",
    ],
    [
      "limit_in_row",
      { most: 15, count: 1, other: SPIN },
      "in_row",
      "You're in Spin right before or after, and two in a row isn't allowed.",
    ],
  ] as const)("%s %o", async (rule, details, reason, message) => {
    expect(await refused(rule, details)).toMatchObject({ result: "refused", reason, message });
  });

  it("about a child, says they", async () => {
    const h = host({ "my.create": refuse("limit_overlap", { most: 1, count: 1, other: SPIN }) });
    expect(
      await h.runTool("book", { classId: "cls_1", forPersonId: "per_leo" }, { caller: PRIYA }),
    ).toMatchObject({ message: "They're in Spin at the same time." });
  });

  it("a drop-in being paid for is held to them too", async () => {
    const h = host({ "order.startHeld": refuse("limit_at_once", { most: 6, count: 6 }) });
    expect(await h.runTool("buy", { classId: "cls_1" }, { caller: PRIYA })).toMatchObject({
      result: "refused",
      reason: "most_at_once",
    });
  });

  it("not open yet: when it opens for them, and how far ahead a plan books", async () => {
    const entries = (opens: Record<string, unknown>) => ({
      "capacity.entry": () => ({ entries: [entry({ opensAt: OPENS, opens })] }),
    });
    const perClass = { holds: false, days: 5, holderDays: 30 };
    expect(
      await refused("state_window_not_open", { opensAt: OPENS }, entries(perClass)),
    ).toMatchObject({
      reason: "not_open",
      opensAt: OPENS,
      message: "Booking opens Thu 28 Jan, 8:00 am. On a plan you can book 30 days before.",
    });
    // On a plan already, or nothing to gain by one: only when it opens.
    for (const opens of [
      { holds: true, days: 7, holderDays: 7 },
      { holds: false, days: 7, holderDays: 7 },
    ]) {
      expect(
        await refused("state_window_not_open", { opensAt: OPENS }, entries(opens)),
      ).toMatchObject({ message: "Booking opens Thu 28 Jan, 8:00 am." });
    }
    // A plan's own days, half a day included; the ones that never pay for the class don't count.
    const h = host(
      {
        "my.create": refuse("state_window_not_open", { opensAt: OPENS }),
        ...entries({ holds: false, days: 7, holderDays: 7 }),
      },
      [plan("Tier", { opensDays: 10.5 }), plan("Yoga", { opensDays: 40, classTypes: ["ct_yoga"] })],
    );
    expect(await h.runTool("book", { classId: "cls_1" }, { caller: PRIYA })).toMatchObject({
      message: "Booking opens Thu 28 Jan, 8:00 am. On a plan you can book 10.5 days before.",
    });
  });

  it("a plan used up: its number, and the plan that covers the next most", async () => {
    const used = (uses: number, period = "week:2027-02-01") =>
      refused("allowance", { reason: "no_uses_left", uses, used: uses, period });
    expect(await used(2)).toMatchObject({
      reason: "used_up",
      detail: "no_uses_left",
      message: "Your plan covers 2 a week. You've used them. See Three.",
      offer: { planId: "Three", title: "Three" },
    });
    // Plans for another kind, time, day or for one-to-ones are never offered.
    expect(await used(4)).toMatchObject({
      message: "Your plan covers 4 a week. You've used them. See Unlimited.",
    });
    expect(await used(1, "month:2027-02")).toMatchObject({
      message: "Your plan covers 1 a month. You've used it. See Monthly.",
    });
    const pass = await used(10, "total");
    expect(pass).toMatchObject({ message: "You've used all 10 classes on your pass." });
    expect(pass.offer).toBeUndefined();
  });

  it("offers only a plan the host says pays for it where the class is", async () => {
    const used = (plans: unknown[]) =>
      refused("allowance", {
        reason: "no_uses_left",
        uses: 2,
        used: 2,
        period: "week:2027-02-01",
        plans,
      });
    expect(await used([{ id: "Unlimited" }])).toMatchObject({ offer: { planId: "Unlimited" } });
    expect((await used([])).offer).toBeUndefined();
  });

  it("a plan that works elsewhere says nothing of when booking opens here", async () => {
    const h = host(
      {
        "my.create": refuse("state_window_not_open", { opensAt: OPENS }),
        "capacity.entry": () => ({
          entries: [entry({ opensAt: OPENS, opens: { holds: false, days: 7, holderDays: 7 } })],
        }),
      },
      [
        plan("Elsewhere", { opensDays: 40, worksAt: "chosen", locations: ["loc_elsewhere"] }),
        plan("Home", { opensDays: 30, worksAt: "home" }),
        plan("Here", { opensDays: 14, worksAt: "every" }),
      ],
    );
    expect(await h.runTool("book", { classId: "cls_1" }, { caller: PRIYA })).toMatchObject({
      message: "Booking opens Thu 28 Jan, 8:00 am. On a plan you can book 14 days before.",
    });
  });

  it("offers nothing where there are no plans, or no Memberships", async () => {
    const details = { reason: "no_uses_left", uses: 3, period: "week:2027-02-01" };
    const without = await refused("allowance", details, {
      "public.list": () => {
        throw new ExtensionToolError("not_found", "No such object");
      },
    });
    expect(without).toMatchObject({ message: "Your plan covers 3 a week. You've used them." });
    expect(without.offer).toBeUndefined();
  });
});

describe("staff see the line and carry on", () => {
  const passing = {
    "capacity.entry": () => ({
      entries: [
        entry({
          opensAt: "2099-01-28T21:00:00.000Z",
          limits: [
            { rule: "overlap", most: 1, count: 1, other: SPIN },
            { rule: "at_once", most: 4, count: 4 },
          ],
        }),
      ],
    }),
  };
  const RULES = [
    { code: "not_open", message: "Booking opens Thu 29 Jan, 8:00 am." },
    { code: "overlap", message: "They're in Spin at the same time." },
    { code: "most_at_once", message: "They have 4 classes booked, the most at once." },
  ];
  const CODES = ["not_open", "overlap", "most_at_once"] as const;
  const created = (h: ReturnType<typeof host>) =>
    h.calls.filter((c) => c.operation === "record.create").map((c) => c.input);

  it("bookFor answers each rule and books nobody, then books with why and which", async () => {
    const h = host(passing);
    const input = { classId: "cls_1", personId: "per_priya" };
    expect(await h.runTool("bookFor", input, { caller: STAFF })).toEqual({
      result: "confirm",
      rules: RULES,
    });
    expect(created(h)).toEqual([]);
    expect(
      await h.runTool(
        "bookFor",
        { ...input, anyway: { rules: [...CODES], reason: "Making up for Monday" } },
        { caller: STAFF },
      ),
    ).toMatchObject({ result: "booked" });
    expect(created(h)[0]).toMatchObject({
      values: {
        anywayReason: "Making up for Monday",
        anywayRules: ["not_open", "overlap", "most_at_once"],
      },
    });
  });

  it("passes only the rules staff were shown, and asks about any other", async () => {
    const h = host(passing);
    const input = { classId: "cls_1", personId: "per_priya", anyway: { rules: ["not_open"] } };
    expect(await h.runTool("bookFor", input, { caller: STAFF })).toEqual({
      result: "confirm",
      rules: RULES.filter((rule) => rule.code !== "not_open"),
    });
    expect(created(h)).toEqual([]);
  });

  it("says first that their bookings are on hold, and lets only a person past it", async () => {
    const h = host({
      ...passing,
      "person.may": () => ({
        items: [{ personId: "per_priya", book: false, bookFrom: null, message: "On hold." }],
      }),
    });
    const input = { classId: "cls_1", personId: "per_priya" };
    const ask = (actor: "human" | "assistant") =>
      h.runTool("bookFor", input, { caller: { ...STAFF, actor } });
    const held = { result: "refused", reason: "on_hold", message: "On hold." };
    expect(await ask("human")).toMatchObject({ ...held, anyway: "person_on_hold" });
    expect(await ask("assistant")).toMatchObject({ ...held, anyway: null });
    expect(created(h)).toEqual([]);
  });

  it("a reason is theirs to give; with nothing passed nothing is kept", async () => {
    const h = host(passing);
    const input = { classId: "cls_1", personId: "per_priya", anyway: { rules: [...CODES] } };
    await h.runTool("bookFor", input, { caller: STAFF });
    expect(created(h)[0]).not.toHaveProperty("values.anywayReason");
    const plain = host();
    await plain.runTool("bookFor", input, { caller: STAFF });
    expect(created(plain)[0]).not.toHaveProperty("values.anywayRules");
  });

  it("booking closed is said with when it did", async () => {
    const h = host({
      "capacity.entry": () => ({ entries: [entry({ closesAt: "2026-01-04T07:00:00.000Z" })] }),
    });
    expect(
      await h.runTool("bookFor", { classId: "cls_1", personId: "per_priya" }, { caller: STAFF }),
    ).toEqual({
      result: "confirm",
      rules: [{ code: "closed", message: "Booking closed Sun 4 Jan, 6:00 pm." }],
    });
  });

  it("a move asks the same way, not counting the booking being moved", async () => {
    const h = host(passing);
    const input = { bookingId: "bkg_1", toClassId: "cls_1" };
    expect(await h.runTool("move", input, { caller: STAFF })).toMatchObject({
      result: "confirm",
      rules: RULES,
    });
    expect(h.calls.find((c) => c.operation === "capacity.entry")?.input).toEqual({
      object: "bookings.class",
      ids: ["cls_1"],
      person: "per_priya",
      leaving: "bkg_1",
    });
    await h.runTool("move", { ...input, anyway: { rules: [...CODES] } }, { caller: STAFF });
    expect(created(h)[0]).toMatchObject({ values: { movedFrom: "bkg_1" } });
  });

  it("the codes kept on a booking are the ones a refusal gives, and staff only read them", () => {
    const { booking } = host().manifest.objects;
    const kept = booking?.fields.anywayRules?.options?.map((o) => o.value);
    expect(kept).toEqual(expect.arrayContaining([...RULE_CODES]));
    expect(booking?.customer?.read).not.toContain("anywayReason");
    expect(booking?.customer?.read).not.toContain("anywayRules");
  });
});

describe("the timetable says when booking opens", () => {
  it("for whoever asks, or the child they book for", async () => {
    const h = host({
      "public.list": (input) => {
        const { id, ...values } = CLASS;
        return { items: input.object === "bookings.class" ? [{ id, values }] : [] };
      },
      "capacity.entry": (input) => ({
        entries: [entry({ opensAt: input.person ? "2027-01-20T21:00:00.000Z" : OPENS })],
      }),
    });
    const read = (input: Record<string, unknown>, caller: typeof PRIYA | typeof PUBLIC) =>
      h.runTool<{ classes: { opensAt: string }[] }>("timetable", input, { caller });
    expect((await read({}, PUBLIC)).classes[0]?.opensAt).toBe(OPENS);
    expect((await read({ forPersonId: "per_leo" }, PRIYA)).classes[0]?.opensAt).toBe(
      "2027-01-20T21:00:00.000Z",
    );
  });

  it("in words: the day within the week, its date beyond it, nothing once open", () => {
    const klass = { opensAt: OPENS, timeZone: "Australia/Sydney" };
    const label = (now: string) => opensLabel(klass, new Date(now));
    expect(label("2027-01-26T00:00:00.000Z")).toBe("Booking opens Thu 8:00 am");
    expect(label("2027-01-27T20:00:00.000Z")).toBe("Booking opens today 8:00 am");
    expect(label("2027-01-10T00:00:00.000Z")).toBe("Booking opens Thu 28 Jan, 8:00 am");
    expect(label(OPENS)).toBe("");
    expect(opensLabel({ ...klass, opensAt: null })).toBe("");
  });
});
