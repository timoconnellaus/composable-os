// Stage 165 (ADRs 2250 to 2253), on a fixture class, booking and bell: a place that comes free is
// given to the next waiter, offered to them, or told to everyone, as the business chose. Asked
// about a place, a waiter has it kept until a moment; yes books them, no or no answer passes it
// on, and nobody is asked in quiet hours or once the cut-off has come. Told, the first to take it
// has it. Every clock is injected; the extension's zone is Sydney (UTC+11 in March).
import { validateManifest } from "@composable-os/sdk";
import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import { z } from "zod";
import { withinHours } from "../src/capacity/waitlist-offers.ts";
import {
  type ActingUser,
  coreRegistry,
  createInvoker,
  createRecord,
  createRegistry,
  defineOperation,
  invoke,
  requireExtensionObject,
  runWaitlistDue,
  updateRecord,
} from "../src/index.ts";
import { rawSql } from "./database.ts";
import { extId, manifest, reconcile } from "./extension-helpers.ts";
import { context, createUser, db, refusal as refused, unique } from "./helpers.ts";

const ext = extId("wo");
const KLASS = `${ext}.klass`;
const BOOKING = `${ext}.booking`;
const BELL = `${ext}.bell`;
const LATE = { at: "klass.startsAt", minutesBefore: 60 } as const;
const WAYS = ["next", "ask", "all"].map((value) => ({ value, label: value }));
const host = (type: "datetime" | "text", label: string) => ({ type, label, readOnly: true });

// biome-ignore lint/suspicious/noExplicitAny: a test changes one part of the declaration.
type Objects = Record<string, any>;

const fixture = (id: string, change: (objects: Objects) => void = () => undefined) => {
  const objects: Objects = {
    klass: {
      label: "Class",
      plural: "Classes",
      titleField: "name",
      fields: {
        name: { type: "text", label: "Name", required: true },
        startsAt: { type: "datetime", label: "Starts at" },
        places: { type: "number", label: "Places" },
        zone: { type: "timezone", label: "Zone" },
        off: { type: "boolean", label: "Cancelled" },
        way: { type: "select", label: "When a place comes free", options: WAYS },
      },
      capacity: { places: "places" },
    },
    booking: {
      label: "Booking",
      plural: "Bookings",
      titleField: "name",
      fields: {
        name: { type: "text", label: "Name" },
        klass: { type: "relation", label: "Class", to: `${id}.klass` },
        person: { type: "relation", label: "Person", to: "person" },
        state: {
          type: "select",
          label: "State",
          options: ["booked", "waiting", "cancelled", "late", "left"].map((value) => ({
            value,
            label: value,
          })),
        },
        promotedAt: host("datetime", "Moved in"),
        passedOverAt: host("datetime", "Passed over"),
        passedOverReason: host("text", "Why"),
        queuedAt: host("datetime", "In line since"),
        askedAt: host("datetime", "Asked"),
        answerBy: host("datetime", "Say yes by"),
        answer: {
          type: "select",
          label: "Answer",
          readOnly: true,
          options: ["yes", "no", "no_answer"].map((value) => ({ value, label: value })),
        },
        answeredAt: host("datetime", "Answered"),
        toldAt: host("datetime", "Told"),
        freeUntil: host("datetime", "Free to cancel until"),
      },
      states: {
        field: "state",
        initial: "booked",
        create: { in: { waiting: ["staff", "customer"] }, closed: "klass.off" },
        requests: { cancel: ["cancelled", "late"] },
        moves: [
          {
            from: "waiting",
            to: "booked",
            by: ["host", "customer"],
            window: { until: "klass.startsAt" },
          },
          { from: "waiting", to: "left", by: ["staff", "customer"], final: true },
          {
            from: "booked",
            to: "cancelled",
            by: ["staff", "customer"],
            final: true,
            window: { until: { ...LATE, orLater: "freeUntil" } },
            bindsStaff: true,
          },
          {
            from: "booked",
            to: "late",
            by: ["staff", "customer"],
            final: true,
            window: { from: { ...LATE, orLater: "freeUntil" } },
          },
        ],
      },
      claims: {
        on: "klass",
        confirmed: ["booked"],
        waitlist: {
          state: "waiting",
          promote: "booked",
          until: { at: "klass.startsAt", minutesBefore: { setting: "stops" } },
          promotedAt: "promotedAt",
          passedOverAt: "passedOverAt",
          passedOverReason: "passedOverReason",
          order: "queuedAt",
          most: { setting: "most" },
          drop: { until: "freeUntil", minutes: { setting: "dropMinutes" }, late: LATE },
          offers: {
            way: { field: "klass.way", setting: "way" },
            minutes: { setting: "answerMinutes" },
            quiet: { from: "quietFrom", until: "quietUntil", zone: "klass.zone" },
            askedAt: "askedAt",
            answerBy: "answerBy",
            answer: "answer",
            answeredAt: "answeredAt",
            toldAt: "toldAt",
            watch: {
              object: "bell",
              on: "klass",
              person: "person",
              active: "active",
              toldAt: "toldAt",
            },
          },
        },
      },
      unique: [{ fields: ["person", "klass"], states: ["booked", "waiting"] }],
      customer: {
        field: "person",
        read: ["person", "klass", "state", "answerBy", "answer", "freeUntil"],
        write: ["klass", "state"],
      },
    },
    bell: {
      label: "Bell",
      plural: "Bells",
      titleField: "name",
      fields: {
        name: { type: "text", label: "Name" },
        klass: { type: "relation", label: "Class", to: `${id}.klass` },
        person: { type: "relation", label: "Person", to: "person" },
        active: { type: "boolean", label: "On" },
        toldAt: host("datetime", "Told"),
      },
    },
  };
  change(objects);
  const minutes = (label: string, value?: number) => ({
    type: "number",
    label,
    ...(value === undefined ? {} : { default: value }),
  });
  return manifest(id, {
    objects,
    settings: {
      way: { type: "select", label: "When a place comes free", options: WAYS, default: "next" },
      stops: minutes("Stops", 120),
      answerMinutes: { ...minutes("Time to say yes", 60), personApproves: true },
      quietFrom: minutes("Quiet from", 21 * 60),
      quietUntil: minutes("Quiet until", 7 * 60),
      most: minutes("Most waiting"),
      dropMinutes: { ...minutes("Free to cancel after getting in"), personApproves: true },
    },
  } as never);
};

let admin: ActingUser;
const at = (now: string) => context(admin, { clock: () => new Date(now) });
// The class is at 18:00 on 10 March in Sydney; the waitlist stops at 16:00 and a cancel is late
// from 17:00.
const ZONE = "Australia/Sydney";
const local = (time: string, day = 10) =>
  new Date(`2026-03-${String(day).padStart(2, "0")}T${time}:00+11:00`).toISOString();
const STARTS = local("18:00");
const NOW = local("10:00", 9);
const plus = (iso: string, minutes: number) =>
  new Date(Date.parse(iso) + minutes * 60_000).toISOString();
const tick = (now: string, maxTold?: number) =>
  runWaitlistDue(db, { clock: () => new Date(now), ...(maxTold ? { maxTold } : {}) });
const system = (now: string) =>
  context(admin, {
    clock: () => new Date(now),
    actor: "automation",
    origin: { surface: "system", automationId: "system.waitlist" },
  });

// What a business has saved, over what the tests start with; read by the host as its settings page
// writes it.
const saved: Record<string, unknown> = { stops: 120 };
async function set(values: Record<string, unknown>) {
  Object.assign(saved, values);
  await rawSql.run(
    "INSERT INTO core_extension_settings (extension_id, value, updated_at, updated_by) VALUES (?, ?, ?, ?) ON CONFLICT (extension_id) DO UPDATE SET value = excluded.value",
    ext,
    JSON.stringify(saved),
    NOW,
    admin.id,
  );
}

async function person(label = "p"): Promise<string> {
  const tag = unique(label);
  const created = await invoke(
    "person.create",
    { givenName: tag, emails: [{ email: `${tag}@waitlist.example` }] },
    context(admin),
  );
  return created.id as string;
}

async function klass(places: number, more: Record<string, unknown> = {}) {
  const created = await invoke(
    "record.create",
    {
      object: KLASS,
      values: { name: unique("Class"), startsAt: STARTS, zone: ZONE, places, ...more },
    },
    at(NOW),
  );
  return created.id as string;
}

async function book(
  k: string,
  state: "booked" | "waiting" = "booked",
  now = NOW,
  who?: string,
): Promise<string> {
  const created = await invoke(
    "record.create",
    { object: BOOKING, values: { klass: k, person: who ?? (await person()), state } },
    at(now),
  );
  return created.id as string;
}

// A customer's own writes, as the seam makes them for one.
const asCustomer = defineOperation({
  name: "fixture.wocustomer",
  description: "Test fixture: joins a waitlist, or takes a free place, as a customer's write.",
  input: z.object({ join: z.string().optional(), take: z.string().optional(), who: z.string() }),
  output: z.object({ ok: z.boolean() }),
  permission: "records:write",
  risk: "write",
  async handler(input, ctx) {
    const booking = requireExtensionObject(BOOKING);
    if (input.join) {
      const values = { klass: input.join, person: input.who, state: "waiting" };
      await createRecord(ctx, booking, values, { by: "customer" });
    }
    if (input.take) {
      const to = { state: "booked" };
      await updateRecord(ctx, booking, input.take, to, { by: "customer", from: "waiting" });
    }
    return { ok: true };
  },
});
const customers = createInvoker(createRegistry([...coreRegistry.list(), asCustomer]));

const values = async (id: string, object = BOOKING) =>
  (await invoke("record.get", { object, id }, context(admin))).values;
const move = (id: string, state: string, now = NOW) =>
  invoke("record.update", { object: BOOKING, id, values: { state } }, at(now));
const answer = (id: string, yes: boolean, now: string, ctx = at(now)) =>
  invoke("waitlist.answer", { object: BOOKING, id, yes }, ctx);
const counter = (id: string) =>
  rawSql.first<{ places: number; held: number; taken: number }>(
    "SELECT places, held, taken FROM core_capacity WHERE object_type = ? AND record_id = ?",
    KLASS,
    id,
  );

/** A full class of one with `n` waiting, first first, and the one booked. */
async function full(n: number, more: Record<string, unknown> = {}) {
  const k = await klass(1, more);
  const booked = await book(k);
  const waiting: string[] = [];
  for (let i = 0; i < n; i++) waiting.push(await book(k, "waiting", plus(NOW, i)));
  return { k, booked, waiting };
}

beforeAll(async () => {
  admin = await createUser("admin");
  await reconcile(fixture(ext));
}, 60_000);
beforeEach(async () => {
  await set({
    way: "next",
    most: null,
    dropMinutes: null,
    answerMinutes: 60,
    quietFrom: 21 * 60,
    quietUntil: 7 * 60,
  });
});

describe("the declaration", () => {
  it("passes the contract, and its mistakes are named", () => {
    expect(validateManifest(fixture("wook")).issues).toEqual([]);
    // biome-ignore lint/suspicious/noExplicitAny: a test breaks one part of the declaration.
    const issues = (change: (waitlist: any, objects: any) => void) => {
      return validateManifest(
        fixture("wobad", (objects) => change(objects.booking.claims.waitlist, objects)),
      ).issues.map((i) => i.path);
    };
    const base = "objects.booking.claims.waitlist";
    expect(issues((w) => (w.order = "name"))).toContain(`${base}.order`);
    expect(issues((w) => (w.offers.way.setting = "stops"))).toContain(`${base}.offers.way.setting`);
    expect(issues((w) => (w.offers.way.field = "klass.name"))).toContain(
      `${base}.offers.way.field`,
    );
    expect(issues((w) => (w.offers.quiet.from = "way"))).toContain(`${base}.offers.quiet.from`);
    expect(issues((_, o) => o.booking.fields.answer.options.pop())).toContain(
      `${base}.offers.answer`,
    );
    expect(issues((w) => (w.offers.watch.object = "nothing"))).toContain(
      `${base}.offers.watch.object`,
    );
    expect(issues((w) => (w.offers.watch.active = "name"))).toContain(
      `${base}.offers.watch.active`,
    );
    expect(issues((w) => (w.drop.until = "name"))).toContain(`${base}.drop.until`);
    // The host tells people of both in an email of its own: only a person sets them.
    expect(issues((w) => (w.offers.minutes = { setting: "stops" }))).toContain(
      `${base}.offers.minutes`,
    );
    expect(issues((w) => (w.drop.minutes = { setting: "stops" }))).toContain(
      `${base}.drop.minutes`,
    );
  });

  it("hours past midnight", () => {
    const quiet = (hour: number) => withinHours(hour * 60, 21 * 60, 7 * 60);
    expect([20, 21, 23, 0, 6, 7].map(quiet)).toEqual([false, true, true, true, true, false]);
    expect(withinHours(600, 540, 660)).toBe(true);
    expect(withinHours(600, 600, 600)).toBe(false);
  });
});

describe("ask the next person", () => {
  beforeEach(() => set({ way: "ask" }));

  it("keeps the place until they answer: yes books them, and it counts as taken meanwhile", async () => {
    const { k, booked, waiting } = await full(2);
    await move(booked, "cancelled");
    expect(await tick(NOW)).toMatchObject({ asked: 1, promoted: 0, released: 0 });
    const [first, second] = waiting as [string, string];
    expect(await values(first)).toMatchObject({
      state: "waiting",
      askedAt: NOW,
      answerBy: plus(NOW, 60),
      answer: null,
    });
    expect(await counter(k)).toEqual({ places: 1, held: 1, taken: 0 });
    // Asked once: the next tick asks nobody else about the same place.
    expect(await tick(plus(NOW, 5))).toMatchObject({ asked: 0, released: 0 });
    expect((await values(second)).askedAt).toBeNull();
    // Nobody else can take it.
    expect((await refused(book(k, "booked", plus(NOW, 6)))).details).toMatchObject({
      rule: "capacity",
    });
    expect(await answer(first, true, plus(NOW, 10))).toEqual({ id: first, booked: true });
    expect(await values(first)).toMatchObject({ state: "booked", answer: "yes" });
    expect(await counter(k)).toEqual({ places: 1, held: 0, taken: 1 });
    expect((await refused(answer(first, true, plus(NOW, 11)))).details).toMatchObject({
      rule: "waitlist",
      reason: "not_waiting",
    });
  });

  it("no passes it on; they stay on the list and are not asked about that place again", async () => {
    const { k, booked, waiting } = await full(2);
    const [first, second] = waiting as [string, string];
    await move(booked, "cancelled");
    await tick(NOW);
    expect(await answer(first, false, plus(NOW, 3))).toEqual({ id: first, booked: false });
    expect(await tick(plus(NOW, 4))).toMatchObject({ asked: 1 });
    expect((await values(second)).answerBy).toBe(plus(NOW, 64));
    expect(await values(first)).toMatchObject({ state: "waiting", answer: "no" });
    await answer(second, false, plus(NOW, 5));
    // Everyone waiting turned it down: it is anyone's.
    expect(await tick(plus(NOW, 6))).toMatchObject({ asked: 0, released: 1 });
    expect(await counter(k)).toEqual({ places: 1, held: 0, taken: 0 });
  });

  it("no answer in time passes it on, and a late yes is told it has gone", async () => {
    const { booked, waiting } = await full(2);
    const [first, second] = waiting as [string, string];
    await move(booked, "cancelled");
    await tick(NOW);
    const over = plus(NOW, 60);
    expect((await refused(answer(first, true, over))).details).toMatchObject({ reason: "gone" });
    expect(await tick(over)).toMatchObject({ asked: 1, passedOver: 1 });
    expect(await values(first)).toMatchObject({
      state: "waiting",
      answer: "no_answer",
      passedOverReason: "no_answer",
    });
    expect((await values(second)).askedAt).toBe(over);
  });

  it("asked at 8:50 pm with an hour: passed on at 9:50 pm, and the next is asked at 7 am", async () => {
    const { k, booked, waiting } = await full(2);
    const [first, second] = waiting as [string, string];
    const evening = local("20:50", 9);
    await move(booked, "cancelled", evening);
    await tick(evening);
    expect((await values(first)).answerBy).toBe(local("21:50", 9));
    expect(await tick(local("21:49", 9))).toMatchObject({ asked: 0, passedOver: 0 });
    expect(await tick(local("21:50", 9))).toMatchObject({ asked: 0, passedOver: 1 });
    expect(await tick(local("06:59"))).toMatchObject({ asked: 0, released: 0 });
    // The place waits for them all night.
    expect(await counter(k)).toEqual({ places: 1, held: 1, taken: 0 });
    expect(await tick(local("07:00"))).toMatchObject({ asked: 1 });
    expect((await values(second)).answerBy).toBe(local("08:00"));
  });

  it("asking stops at the cut-off: the time to answer ends there, and the place is anyone's", async () => {
    const { k, booked, waiting } = await full(2);
    const [first, second] = waiting as [string, string];
    await move(booked, "cancelled", local("15:30"));
    await tick(local("15:30"));
    expect((await values(first)).answerBy).toBe(local("16:00"));
    const out = await tick(local("16:00"));
    expect(out).toMatchObject({ asked: 0, passedOver: 1, released: 1 });
    expect(await counter(k)).toEqual({ places: 1, held: 0, taken: 0 });
    // Told the place is open to anyone, and not also that it went to someone else.
    expect(await values(first)).toMatchObject({ passedOverReason: null, toldAt: local("16:00") });
    expect((await values(second)).toldAt).toBe(local("16:00"));
    // Once.
    expect(await tick(local("16:01"))).toMatchObject({ told: 0 });
  });

  it("the class's own way stands over the business's", async () => {
    const { booked, waiting } = await full(1, { way: "next" });
    await move(booked, "cancelled");
    expect(await tick(NOW)).toMatchObject({ asked: 0, promoted: 1 });
    expect((await values(waiting[0] as string)).state).toBe("booked");
  });

  it("two places, two asked; one leaving while asked passes theirs on", async () => {
    const k = await klass(2);
    const [a, b] = [await book(k), await book(k)];
    const w = [
      await book(k, "waiting", NOW),
      await book(k, "waiting", plus(NOW, 1)),
      await book(k, "waiting", plus(NOW, 2)),
    ] as const;
    await move(a, "cancelled");
    await move(b, "cancelled");
    expect(await tick(NOW)).toMatchObject({ asked: 2 });
    expect((await values(w[2])).askedAt).toBeNull();
    await move(w[0], "left", plus(NOW, 2));
    expect(await tick(plus(NOW, 3))).toMatchObject({ asked: 1 });
    expect((await values(w[2])).askedAt).toBe(plus(NOW, 3));
    expect(await counter(k)).toEqual({ places: 2, held: 2, taken: 0 });
  });

  it("a yes and the clock at once: one of them, and the place is never lost", async () => {
    const { k, booked, waiting } = await full(1);
    const first = waiting[0] as string;
    await move(booked, "cancelled");
    await tick(NOW);
    const settled = await Promise.allSettled([
      answer(first, true, plus(NOW, 59)),
      invoke(
        "waitlist.passOver",
        { object: BOOKING, id: first, on: k, reason: "no_answer" },
        system(plus(NOW, 60)),
      ),
      answer(first, false, plus(NOW, 59)),
    ]);
    expect(settled.filter((s) => s.status === "fulfilled")).toHaveLength(1);
    const after = await values(first);
    expect(await counter(k)).toEqual(
      after.state === "booked"
        ? { places: 1, held: 0, taken: 1 }
        : { places: 1, held: 1, taken: 0 },
    );
  });

  it("an ask left open when the class is cancelled can no longer be answered", async () => {
    const { k, booked, waiting } = await full(1);
    await move(booked, "cancelled");
    await tick(NOW);
    await invoke("record.update", { object: KLASS, id: k, values: { off: true } }, at(NOW));
    expect((await refused(answer(waiting[0] as string, true, plus(NOW, 1)))).details).toMatchObject(
      { rule: "state_closed" },
    );
  });
});

describe("tell everyone", () => {
  beforeEach(() => set({ way: "all" }));

  it("keeps nobody a place, tells each once, and tells them again of another", async () => {
    const { k, booked, waiting } = await full(3);
    await move(booked, "cancelled");
    expect(await tick(NOW)).toMatchObject({ told: 3, released: 1, asked: 0, promoted: 0 });
    expect(await counter(k)).toEqual({ places: 1, held: 0, taken: 0 });
    expect(await tick(plus(NOW, 1))).toMatchObject({ told: 0 });
    const taker = await book(k, "booked", plus(NOW, 2));
    expect(await tick(plus(NOW, 3))).toMatchObject({ told: 0 });
    await move(taker, "cancelled", plus(NOW, 4));
    expect(await tick(plus(NOW, 4))).toMatchObject({ told: 3 });
    expect((await values(waiting[0] as string)).toldAt).toBe(plus(NOW, 4));
  });

  it("nobody is told in quiet hours, or once the class has started", async () => {
    // Other tests' classes are on the same day, so this looks at its own.
    const { booked, waiting } = await full(1);
    const told = async (id: string | undefined) => (await values(id as string)).toldAt;
    await move(booked, "cancelled", local("22:00", 9));
    await tick(local("22:00", 9));
    expect(await told(waiting[0])).toBeNull();
    await tick(local("07:00"));
    expect(await told(waiting[0])).toBe(local("07:00"));
    const late = await full(1);
    await move(late.booked, "late", local("17:59"));
    await tick(STARTS);
    expect(await told(late.waiting[0])).toBeNull();
  });

  it("five say yes at once: one gets it, four stay on the list", async () => {
    const k = await klass(1);
    const booked = await book(k);
    const people = await Promise.all(Array.from({ length: 5 }, () => person("five")));
    const waiting: string[] = [];
    for (const who of people) waiting.push(await book(k, "waiting", NOW, who));
    await move(booked, "cancelled");
    await tick(NOW);
    const said = await Promise.allSettled(
      waiting.map((id) =>
        customers.invoke("fixture.wocustomer", { take: id, who: id }, at(plus(NOW, 1))),
      ),
    );
    expect(said.filter((s) => s.status === "fulfilled")).toHaveLength(1);
    const states = await Promise.all(waiting.map(async (id) => (await values(id)).state));
    expect(states.filter((s) => s === "booked")).toHaveLength(1);
    expect(states.filter((s) => s === "waiting")).toHaveLength(4);
    expect(await counter(k)).toEqual({ places: 1, held: 0, taken: 1 });
  });
});

describe("only told (the bell)", () => {
  const bell = async (k: string, who: string, active = true) =>
    (
      await invoke(
        "record.create",
        { object: BELL, values: { klass: k, person: who, active } },
        at(NOW),
      )
    ).id as string;

  it("told when a place is open to anyone, never while one is kept for the queue, nor once booked", async () => {
    const { k, booked } = await full(0);
    const [on, off, inIt] = [
      await bell(k, await person()),
      await bell(k, await person(), false),
      await bell(k, (await values(booked)).person as string),
    ];
    expect(await tick(NOW)).toMatchObject({ told: 0 });
    const waiter = await book(k, "waiting");
    await move(booked, "cancelled");
    // The waiter is moved in: there was never a place open to anyone.
    expect(await tick(NOW)).toMatchObject({ promoted: 1, told: 0 });
    await move(waiter, "cancelled", plus(NOW, 1));
    expect(await tick(plus(NOW, 1))).toMatchObject({ told: 2 });
    expect((await values(on, BELL)).toldAt).toBe(plus(NOW, 1));
    expect((await values(off, BELL)).toldAt).toBeNull();
    // Theirs rang too: they had cancelled.
    expect((await values(inIt, BELL)).toldAt).toBe(plus(NOW, 1));
  });

  it("a cancelled class's bells are left alone: nothing is tried, and nothing is written", async () => {
    const { k, booked } = await full(0);
    const id = await bell(k, await person());
    await invoke("record.update", { object: KLASS, id: k, values: { off: true } }, at(NOW));
    await move(booked, "cancelled");
    const tries = async () =>
      (
        await rawSql.first<{ n: number }>(
          "SELECT CAST(count(*) AS int) AS n FROM core_audit WHERE operation = 'waitlist.tell'",
        )
      )?.n;
    const before = await tries();
    expect(await tick(NOW)).toMatchObject({ told: 0, failed: 0 });
    expect(await tick(plus(NOW, 1))).toMatchObject({ told: 0, failed: 0 });
    expect(await tries()).toBe(before);
    expect((await values(id, BELL)).toldAt).toBeNull();
  });

  it("people who are not to be told yet never keep others from being told", async () => {
    // A sooner class that books its next person in: three wait beside a free place they could not
    // have, and it is not theirs to be told of before the cut-off.
    const sooner = await full(3, { way: "next", startsAt: plus(STARTS, -240) });
    const later = await full(0, { startsAt: plus(STARTS, -180) });
    const id = await bell(later.k, await person());
    await rawSql.run(
      "UPDATE core_capacity SET places = 2 WHERE object_type = ? AND record_id = ?",
      KLASS,
      sooner.k,
    );
    await move(later.booked, "cancelled");
    expect(await tick(NOW, 1)).toMatchObject({ told: 1 });
    expect((await values(id, BELL)).toldAt).not.toBeNull();
    expect((await values(sooner.waiting[0] as string)).toldAt).toBeNull();
  });
});

describe("what staff do by hand", () => {
  it("move up: first in line, the others in their order", async () => {
    const { booked, waiting } = await full(3);
    const [a, b, c] = waiting as [string, string, string];
    const up = (id: string) => invoke("waitlist.moveUp", { object: BOOKING, id }, at(NOW));
    expect(await up(c)).toEqual({ id: c, from: 3 });
    expect(await up(c)).toEqual({ id: c, from: 1 });
    const at1 = (id: string) =>
      invoke("waitlist.position", { object: BOOKING, id }, context(admin));
    expect((await Promise.all([a, b, c].map(at1))).map((p) => p.position)).toEqual([2, 3, 1]);
    await move(booked, "cancelled");
    await tick(NOW);
    expect((await values(c)).state).toBe("booked");
  });

  it("offer: kept for the one they chose, whichever way the business gives places", async () => {
    const { k, booked, waiting } = await full(2);
    const [first, second] = waiting as [string, string];
    const offer = (id: string, now = NOW) =>
      invoke("waitlist.offer", { object: BOOKING, id }, at(now));
    expect((await refused(offer(second))).details).toMatchObject({ reason: "none_free" });
    await move(booked, "cancelled");
    expect(await offer(second)).toMatchObject({ answerBy: plus(NOW, 60) });
    expect((await refused(offer(second))).details).toMatchObject({ reason: "asked" });
    expect((await refused(offer(first))).details).toMatchObject({ reason: "none_free" });
    // The next is not moved into the place kept for them.
    expect(await tick(plus(NOW, 1))).toMatchObject({ promoted: 0, released: 0 });
    await answer(second, true, plus(NOW, 2));
    expect(await counter(k)).toEqual({ places: 1, held: 0, taken: 1 });
    expect((await values(first)).state).toBe("waiting");
  });

  it("offer: a place open to anyone is kept from then on; not after the cut-off", async () => {
    await set({ way: "all" });
    const { k, booked, waiting } = await full(1);
    await move(booked, "cancelled");
    await tick(NOW);
    await invoke("waitlist.offer", { object: BOOKING, id: waiting[0] as string }, at(plus(NOW, 1)));
    expect(await counter(k)).toEqual({ places: 1, held: 1, taken: 0 });
    expect(await tick(plus(NOW, 2))).toMatchObject({ released: 0 });
    const late = await full(1);
    await move(late.booked, "late", local("17:30"));
    expect(
      (
        await refused(
          invoke(
            "waitlist.offer",
            { object: BOOKING, id: late.waiting[0] as string },
            at(local("17:31")),
          ),
        )
      ).details,
    ).toMatchObject({ reason: "closed" });
  });

  it("asking and telling are the host's own", async () => {
    const { k, waiting } = await full(1);
    for (const name of ["waitlist.ask", "waitlist.tell"] as const) {
      const out = await refused(
        invoke(name, { object: BOOKING, id: waiting[0] as string, on: k }, context(admin)),
      );
      expect(out.code).toBe("forbidden");
    }
  });
});

describe("the most who may wait", () => {
  const join = async (k: string) =>
    customers.invoke("fixture.wocustomer", { join: k, who: await person("join") }, at(NOW));

  it("a customer past it is refused; staff may add one more", async () => {
    await set({ most: 2 });
    const { k } = await full(2);
    expect((await refused(join(k))).details).toMatchObject({
      rule: "waitlist",
      reason: "list_full",
      most: 2,
    });
    expect((await values(await book(k, "waiting"))).state).toBe("waiting");
  });

  it("joining at once never goes past it", async () => {
    await set({ most: 3 });
    const { k } = await full(0);
    const joined = await Promise.allSettled(Array.from({ length: 8 }, () => join(k)));
    expect(joined.filter((j) => j.status === "fulfilled")).toHaveLength(3);
  });
});

describe("time to cancel for free after getting in late", () => {
  it("set when less is left, never past the start; empty otherwise", async () => {
    await set({ way: "next", dropMinutes: 30, stops: 0 });
    try {
      const early = await full(1);
      await move(early.booked, "cancelled", local("12:00"));
      await tick(local("12:00"));
      expect((await values(early.waiting[0] as string)).freeUntil).toBeNull();
      const late = await full(1);
      await move(late.booked, "late", local("17:20"));
      await tick(local("17:20"));
      const id = late.waiting[0] as string;
      expect((await values(id)).freeUntil).toBe(local("17:50"));
      // In time until then, and late after it.
      const cancel = (now: string) =>
        invoke("record.update", { object: BOOKING, id, values: { state: "cancel" } }, at(now));
      await cancel(local("17:49"));
      expect((await values(id)).state).toBe("cancelled");
      const last = await full(1);
      await move(last.booked, "late", local("17:50"));
      await tick(local("17:50"));
      expect((await values(last.waiting[0] as string)).freeUntil).toBe(STARTS);
    } finally {
      await set({ stops: 120 });
    }
  });
});
