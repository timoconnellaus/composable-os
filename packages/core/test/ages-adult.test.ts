// Stage 167 (ADRs 2270 and 2271): an adult with a child, on a fixture class and booking. What the
// real packs do with it (tools, passes, weekly bookings, orders) is in
// apps/runner/test/bookings-adults.test.ts. Here: what the contract asks of the declaration, two
// bookings made at once, the waitlist, a class called off, and what an AI is told. Every clock is
// injected.
import {
  AGES_ADULT,
  adultFields,
  adultWithFields,
  ageFields,
  validateManifest,
} from "@composable-os/sdk";
import { beforeAll, describe, expect, it } from "vitest";
import { type ActingUser, invoke, runWaitlistDue } from "../src/index.ts";
import { extId, manifest, reconcile } from "./extension-helpers.ts";
import { context, createUser, db, refusal, unique } from "./helpers.ts";

const ext = extId("aw");
const KLASS = `${ext}.klass`;
const BOOKING = `${ext}.booking`;
const NOW = "2026-03-05T00:00:00.000Z";

const fixture = (id: string) =>
  manifest(id, {
    objects: {
      klass: {
        label: "Class",
        plural: "Classes",
        titleField: "name",
        fields: {
          name: { type: "text", label: "Name", required: true },
          startsAt: { type: "datetime", label: "Starts at" },
          places: { type: "number", label: "Places" },
          ...ageFields(),
          ...adultFields(),
        },
        ages: AGES_ADULT,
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
            options: ["booked", "waiting", "left", "cancelled"].map((value) => ({
              value,
              label: value,
            })),
          },
          withChild: { type: "boolean", label: "There with a child", readOnly: true },
          ...adultWithFields(),
          promotedAt: { type: "datetime", label: "Promoted", readOnly: true },
          passedOverAt: { type: "datetime", label: "Passed over", readOnly: true },
          passedOverReason: { type: "text", label: "Why", readOnly: true },
        },
        states: {
          field: "state",
          initial: "booked",
          create: { in: { waiting: ["staff", "customer"] } },
          moves: [
            { from: "waiting", to: "booked", by: ["host"] },
            { from: "waiting", to: "left", by: ["staff", "customer"], final: true },
            { from: "booked", to: "cancelled", by: ["staff", "customer"], final: true },
          ],
        },
        agesOf: {
          person: "person",
          of: "klass",
          on: "klass.startsAt",
          enter: ["booked", "waiting"],
          adult: {
            with: "adult",
            name: "adultName",
            states: ["booked", "waiting"],
            waits: "waiting",
            same: "klass",
            as: "withChild",
            release: "cancelled",
          },
          tick: "ticked",
        },
        claims: {
          on: "klass",
          confirmed: ["booked"],
          waitlist: {
            state: "waiting",
            promote: "booked",
            until: { at: "klass.startsAt", minutesBefore: 60 },
            promotedAt: "promotedAt",
            passedOverAt: "passedOverAt",
            passedOverReason: "passedOverReason",
          },
        },
      },
    },
  });

let admin: ActingUser;
const at = (now: string, over: Record<string, unknown> = {}) =>
  context(admin, { clock: () => new Date(now), ...over });
const staff = (name: string, input: unknown, now = NOW, over = {}) =>
  invoke(name as never, input as never, at(now, over)) as Promise<Record<string, unknown>>;

beforeAll(async () => {
  admin = await createUser("admin");
  await reconcile(fixture(ext));
}, 60_000);

async function person(givenName: string, birthDate: string): Promise<string> {
  const { id } = await staff("person.create", { givenName, displayName: unique(givenName) });
  await staff("person.birthDate.set", { personId: id, birthDate });
  return id as string;
}
const child = (name = "Leo") => person(name, "2016-05-01");
const adult = (name = "Priya") => person(name, "1988-02-02");
const klass = async (values: Record<string, unknown>) =>
  (
    await staff("record.create", {
      object: KLASS,
      values: { name: "Kids", places: 9, startsAt: "2026-03-10T08:00:00.000Z", ...values },
    })
  ).id as string;
const book = (k: string, who: string, more: Record<string, unknown> = {}) =>
  staff("record.create", {
    object: BOOKING,
    values: { klass: k, person: who, state: "booked", ...more },
  });
const on = async (k: string) =>
  (
    (await staff("record.list", {
      object: BOOKING,
      filter: { field: "klass", op: "eq", value: k },
      limit: 50,
    })) as { items: { id: string; values: Record<string, unknown> }[] }
  ).items;
const live = async (k: string) =>
  (await on(k)).filter((b) => ["booked", "waiting"].includes(String(b.values.state)));

it("the declaration passes the contract, and its mistakes are named", () => {
  expect(validateManifest(fixture("okadult")).issues).toEqual([]);
  // biome-ignore lint/suspicious/noExplicitAny: a declaration broken on purpose.
  const broken = fixture("badadult") as any;
  delete broken.objects.booking.agesOf.adult.release;
  broken.objects.booking.agesOf.adult.with = "klass";
  const paths = validateManifest(broken).issues.map((issue) => issue.path);
  expect(paths.filter((path) => path.startsWith("objects.booking.agesOf.adult"))).not.toEqual([]);
});

describe("two at once", () => {
  it("one adult never brings more than so many, however they are booked", async () => {
    const k = await klass({ adultUnder: 13, adultMost: 1 });
    const priya = await adult();
    const children = await Promise.all(["Leo", "Ava"].map(child));
    const answers = await Promise.allSettled(children.map((c) => book(k, c, { adult: priya })));
    expect(answers.filter((a) => a.status === "fulfilled")).toHaveLength(1);
    for (const a of answers) {
      if (a.status === "rejected") expect(a.reason.details).toMatchObject({ rule: "adult_full" });
    }
    expect(await live(k)).toHaveLength(1);
  });

  it("two children booked at once with one adult who needs a place: one place is theirs", async () => {
    const k = await klass({ adultUnder: 13, adultPlace: "place" });
    const priya = await adult();
    const children = [await child("Leo"), await child("Ava")];
    await Promise.allSettled(children.map((c) => book(k, c, { adult: priya })));
    const booked = await live(k);
    const theirs = booked.filter((b) => b.values.person === priya);
    expect(theirs.length).toBeGreaterThan(0);
    // No child is ever there without the adult's place.
    expect(theirs[0]?.values).toMatchObject({ withChild: true });
  });

  it("an adult's place is never given back as a child is booked with it", async () => {
    const k = await klass({ adultUnder: 13, adultPlace: "place" });
    const [priya, leo] = [await adult(), await child()];
    const own = await book(k, priya);
    await Promise.allSettled([
      book(k, leo, { adult: priya }),
      staff("record.update", { object: BOOKING, id: own.id, values: { state: "cancelled" } }),
    ]);
    const booked = (await live(k)).map((b) => b.values.person);
    expect(booked.includes(leo)).toBe(booked.includes(priya) && booked.includes(leo));
  });
});

describe("the waitlist", () => {
  it("gives a place to a child whose adult stays, and keeps who comes", async () => {
    const k = await klass({ adultUnder: 13, places: 1 });
    const [ana, leo, priya] = [await adult("Ana"), await child(), await adult()];
    const first = await book(k, ana);
    const waits = await book(k, leo, { state: "waiting", adult: priya });
    await staff("record.update", { object: BOOKING, id: first.id, values: { state: "cancelled" } });
    await runWaitlistDue(db, { clock: () => new Date(NOW) });
    const kept = await staff("record.get", { object: BOOKING, id: waits.id });
    expect(kept.values).toMatchObject({ state: "booked", adult: priya, adultName: "Priya" });
  });

  it("is not joined by a child and an adult who both need a place", async () => {
    const k = await klass({ adultUnder: 13, adultPlace: "place", places: 1 });
    await book(k, await adult("Ana"));
    const e = await refusal(book(k, await child(), { state: "waiting", adult: await adult() }));
    expect(e.details).toMatchObject({ rule: "adult_place", together: true });
    expect(e.message).toBe("There isn't room for both Leo and Priya. Neither is booked.");
  });
});

describe("what is told", () => {
  it("tells an AI the rule and never whether one person needs somebody that day", async () => {
    const k = await klass({ adultUnder: 13 });
    const ai = { actor: "assistant" };
    expect(await staff("ages.adults", { object: KLASS, ids: [k] }, NOW, ai)).toMatchObject({
      items: [{ id: k, under: 13, most: 2, place: false, tick: null, needed: null }],
      adults: [],
    });
    const asked = { object: KLASS, ids: [k], personId: await child(), day: "2026-03-10" };
    expect((await refusal(staff("ages.adults", asked, NOW, ai))).code).toBe("forbidden");
    expect(await staff("ages.adults", asked)).toMatchObject({ items: [{ needed: true }] });
  });

  it("stops on the birthday, by the class's day and not today's", async () => {
    // 13 on the day of the class.
    const mia = await person("Mia", "2013-03-10");
    await book(await klass({ adultUnder: 13 }), mia);
    const e = await refusal(
      book(await klass({ adultUnder: 13, startsAt: "2026-03-09T08:00:00.000Z" }), mia),
    );
    expect(e.message).toBe("Mia is 12. An adult must be with Mia.");
    // Too young now, and old enough by a later one: said as it will be.
    const kim = await person("Kim", "2016-03-08");
    expect((await refusal(book(await klass({ adultUnder: 13 }), kim))).message).toBe(
      "Kim will be 10 that day. An adult must be with Kim.",
    );
  });
});
