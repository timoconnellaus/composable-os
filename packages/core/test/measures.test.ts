// Stage 82 step 1 (ADR 1020): measures. A shipped pack declares `measures` of the six shapes and
// `counted` and `leaves` on its signals; the contract refuses a bad declaration and a runtime
// extension's. A counted signal adds one to the Person's tally for the business's day in the
// batch of the write that made it (one statement however many records), a declared `leaves`
// takes one off, and a bulk write is marked. A re-run of a write that moves nothing counts
// nothing; merge adds the tallies and keeps the later answer without counting anything twice;
// erase deletes both. (Answers on submit: intake-forms-pack.test.ts; failed in a row:
// subscriptions.test.ts; the Bookings pack's ticks: apps/runner/test/bookings-attendance.test.ts.)
import type { CrmDb } from "@composable-os/db";
import { journeySignalLeaves, validateManifest } from "@composable-os/sdk";
import type { Compilable, CompiledQuery } from "kysely";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { type ActingUser, checkManifest, invokeByName, localParts } from "../src/index.ts";
import { rawSql } from "./database.ts";
import { extId, manifest, reconcile } from "./extension-helpers.ts";
import { context, createUser, db, unique } from "./helpers.ts";

const ext = extId("meas");
const VISIT = `${ext}.visit`;

const OBJECTS = {
  visit: {
    label: "Visit",
    plural: "Visits",
    titleField: "title",
    fields: {
      title: { type: "text", label: "Title" },
      person: { type: "relation", label: "Person", to: "person" },
      at: { type: "datetime", label: "At" },
      state: {
        type: "select",
        label: "State",
        options: [
          { value: "booked", label: "Booked" },
          { value: "attended", label: "Attended" },
          { value: "cancelled", label: "Cancelled" },
        ],
      },
    },
    states: {
      field: "state",
      initial: "booked",
      create: { in: { attended: ["staff"] } },
      moves: [
        { from: "booked", to: "attended", by: ["staff"] },
        { from: "attended", to: "booked", by: ["staff"] },
        { from: "booked", to: "cancelled", by: ["staff"], final: true },
      ],
    },
    customer: { field: "person", read: ["title"], write: [] },
  },
} as const;

const SIGNALS = {
  attended: {
    label: "Attended",
    object: "visit",
    enters: ["attended"],
    counted: true,
    leaves: ["booked"],
  },
  booked: { label: "Booked", object: "visit" },
} as const;

// As installed: a visit is about its session's day (as a booking is about its class's), and a note
// declares no day, so it counts on the day of the write's clock.
const INSTALLED_OBJECTS = {
  ...OBJECTS,
  visit: {
    ...OBJECTS.visit,
    fields: {
      ...OBJECTS.visit.fields,
      session: { type: "relation", label: "Session", to: `${ext}.session` },
    },
  },
  session: {
    label: "Session",
    plural: "Sessions",
    titleField: "title",
    fields: {
      title: { type: "text", label: "Title" },
      startsAt: { type: "datetime", label: "Starts" },
    },
  },
  note: {
    label: "Note",
    plural: "Notes",
    titleField: "title",
    fields: {
      title: { type: "text", label: "Title" },
      person: { type: "relation", label: "Person", to: "person" },
    },
  },
};
const INSTALLED_SIGNALS = {
  ...SIGNALS,
  attended: { ...SIGNALS.attended, day: "session.startsAt" },
  noted: { label: "Noted", object: "note", person: "person", counted: true },
};

const MEASURES = {
  daysSince: {
    label: "Days since a visit",
    shape: "daysSince",
    signal: ["attended", "booked"],
    baseline: "memberships.started",
  },
  visits: {
    label: "Visits",
    shape: "countIn",
    signal: "attended",
    unit: { one: "visit", other: "visits" },
  },
  usual: {
    label: "Usual visits",
    shape: "usualRate",
    signal: "attended",
    unit: { one: "visit", other: "visits" },
    weeks: 8,
    comparisons: ["underShare"],
  },
  state: { label: "Visit state", shape: "state", object: "visit" },
  ahead: {
    label: "Booked ahead",
    shape: "state",
    object: "visit",
    yes: ["booked"],
    within: { field: "at" },
  },
  stuck: {
    label: "Days in state",
    shape: "figure",
    figure: "daysInState",
    object: "visit",
    unit: { one: "day", other: "days" },
  },
  failed: {
    label: "Failed",
    shape: "figure",
    figure: "failedInRow",
    unit: { one: "payment", other: "payments" },
  },
  answer: { label: "Answer", shape: "answer" },
} as const;

let admin: ActingUser;
let zone: string;

beforeAll(async () => {
  admin = await createUser("admin");
  await reconcile(
    manifest(ext, {
      objects: INSTALLED_OBJECTS,
      journeySignals: INSTALLED_SIGNALS,
      measures: MEASURES,
    } as never),
  );
  // A zone far from UTC, so the business's day is not the UTC one for half of every day.
  zone = "Pacific/Kiritimati";
  await rawSql.run(
    "INSERT INTO core_settings (key, value, updated_at) VALUES ('org_timezone', ?, 'now') ON CONFLICT (key) DO UPDATE SET value = excluded.value",
    JSON.stringify(zone),
  );
});

afterAll(async () => {
  await rawSql.run("DELETE FROM core_settings WHERE key = 'org_timezone'");
});

const person = async () =>
  (
    (await invokeByName("person.create", { displayName: unique("P") }, context(admin))) as {
      id: string;
    }
  ).id;

const create = async (values: Record<string, unknown>, ctx = context(admin)) =>
  (
    (await invokeByName(
      "record.create",
      { object: VISIT, values: { title: "V", ...values } },
      ctx,
    )) as {
      id: string;
    }
  ).id;

const update = (id: string, values: Record<string, unknown>) =>
  invokeByName("record.update", { object: VISIT, id, values }, context(admin));

const today = () => localParts(new Date().toISOString(), zone).date;

async function tallies(personId: string) {
  const results = await rawSql.all<{ signal: string; day: string; n: number; bulk: number }>(
    "SELECT signal, day, n, bulk FROM core_person_tally WHERE person_id = ? ORDER BY signal, day",
    personId,
  );
  return results;
}

/** The SQL of every statement in every batch a call writes. */
function counting() {
  const batches: string[][] = [];
  const counted: CrmDb = {
    query: db.query,
    async batch(statements: readonly (Compilable | CompiledQuery)[]) {
      batches.push(
        statements.map(
          (s) =>
            ("compile" in s && typeof s.compile === "function" ? s.compile() : (s as CompiledQuery))
              .sql,
        ),
      );
      return db.batch(statements);
    },
  };
  const tallyStatements = () =>
    batches.flat().filter((sql) => sql.includes("INSERT INTO core_person_tally"));
  return { counted, tallyStatements };
}

describe("the declaration", () => {
  const issues = (extra: Record<string, unknown>) =>
    validateManifest({
      id: "measx",
      version: "1.0.0",
      contractVersion: 1,
      objects: OBJECTS,
      journeySignals: SIGNALS,
      ...extra,
    }).issues.map((i) => i.path);

  it("takes the six shapes, checked against the pack's own signals, objects and states", () => {
    expect(issues({ measures: MEASURES })).toEqual([]);
    const one = (measure: Record<string, unknown>) => issues({ measures: { m: measure } });
    // A count reads this pack's own counted signal.
    expect(
      one({ label: "A", shape: "countIn", signal: "booked", unit: { one: "a", other: "b" } }),
    ).toEqual(["measures.m.signal"]);
    expect(
      one({
        label: "A",
        shape: "countIn",
        signal: "bookings.attended",
        unit: { one: "a", other: "b" },
      }),
    ).toEqual(["measures.m.signal"]);
    expect(one({ label: "A", shape: "daysSince", signal: "nope" })).toEqual(["measures.m.signal"]);
    // Another pack's signal is read when that pack is on; this pack's own must be declared.
    expect(one({ label: "A", shape: "daysSince", signal: `measx.nope` })).toEqual([
      "measures.m.signal",
    ]);
    expect(one({ label: "A", shape: "daysSince", signal: "other.thing" })).toEqual([]);
    expect(one({ label: "A", shape: "state", object: "nope" })).toEqual(["measures.m.object"]);
    expect(one({ label: "A", shape: "state", object: "visit", yes: ["gone"] })).toEqual([
      "measures.m.yes.0",
    ]);
    expect(one({ label: "A", shape: "state", object: "visit", within: { field: "at" } })).toEqual([
      "measures.m.within",
    ]);
    expect(
      one({
        label: "A",
        shape: "state",
        object: "visit",
        yes: ["booked"],
        within: { field: "title" },
      }),
    ).toEqual(["measures.m.within.field"]);
    // A comparison its shape does not offer.
    expect(one({ label: "A", shape: "state", object: "visit", comparisons: ["atLeast"] })).toEqual([
      "measures.m.comparisons.0",
    ]);
    expect(
      one({ label: "A", shape: "state", object: "visit", yes: ["booked"], comparisons: ["is"] }),
    ).toEqual(["measures.m.comparisons.0"]);
    const unit = { one: "a", other: "b" };
    expect(one({ label: "A", shape: "figure", figure: "usesLeft", unit })).toEqual([
      "measures.m.object",
    ]);
    expect(one({ label: "A", shape: "figure", figure: "usesLeft", object: "visit", unit })).toEqual(
      ["measures.m.object"],
    );
    expect(
      one({ label: "A", shape: "figure", figure: "failedInRow", object: "visit", unit }),
    ).toEqual(["measures.m.object"]);
    // No SQL, no shape of its own.
    expect(one({ label: "A", shape: "sql", sql: "SELECT 1" })).not.toEqual([]);
    expect(one({ label: "A", shape: "answer", sql: "SELECT 1" })).not.toEqual([]);
  });

  it("checks counted and leaves on a signal", () => {
    const signal = (extra: Record<string, unknown>) =>
      issues({
        journeySignals: { a: { label: "A", object: "visit", enters: ["attended"], ...extra } },
      });
    expect(signal({ counted: true, leaves: ["booked"] })).toEqual([]);
    expect(signal({ leaves: ["booked"] })).toEqual(["journeySignals.a.leaves"]);
    // No move goes from attended to cancelled; and a state it enters is not one it leaves.
    expect(signal({ counted: true, leaves: ["cancelled"] })).toEqual(["journeySignals.a.leaves.0"]);
    expect(signal({ counted: true, leaves: ["attended"] })).toEqual(["journeySignals.a.leaves.0"]);
    expect(signal({ counted: true, leaves: ["gone"] })).toEqual(["journeySignals.a.leaves.0"]);
    expect(
      issues({
        journeySignals: { a: { label: "A", object: "visit", counted: true, leaves: ["booked"] } },
      }),
    ).toEqual(["journeySignals.a.leaves"]);
    expect(
      journeySignalLeaves(SIGNALS.attended, "state", { state: "attended" }, { state: "booked" }),
    ).toBe(true);
    expect(
      journeySignalLeaves(SIGNALS.attended, "state", { state: "booked" }, { state: "booked" }),
    ).toBe(false);
    expect(journeySignalLeaves(SIGNALS.attended, "state", null, { state: "booked" })).toBe(false);
  });

  it("a runtime extension cannot declare measures or counted signals; a shipped one can", async () => {
    const id = extId("measrt");
    const now = new Date().toISOString();
    const both = manifest(id, {
      objects: OBJECTS,
      journeySignals: SIGNALS,
      measures: MEASURES,
    } as never);
    const runtime = await checkManifest(db.query, id, both, now, { source: "runtime" });
    expect(runtime.plan).toBeNull();
    const paths = runtime.issues.filter((i) => i.code === "outside_audience").map((i) => i.path);
    expect(paths).toEqual(expect.arrayContaining(["measures.visits", "journeySignals.attended"]));
    const shipped = await checkManifest(db.query, id, both, now, { source: "shipped" });
    expect(shipped.issues).toEqual([]);
  });
});

describe("tallies", () => {
  it("a tick adds one on the business's day in the write's batch; one taken back takes it off", async () => {
    const p = await person();
    const { counted, tallyStatements } = counting();
    const id = await create({ person: p }, context(admin, { db: counted }));
    // Booked is no visit.
    expect(await tallies(p)).toEqual([]);
    expect(tallyStatements()).toHaveLength(0);
    await update(id, { state: "attended" });
    expect(await tallies(p)).toEqual([{ signal: `${ext}.attended`, day: today(), n: 1, bulk: 0 }]);
    // A write that moves nothing (a re-run, a rename) counts nothing.
    await update(id, { state: "attended" });
    await update(id, { title: "Renamed" });
    expect((await tallies(p))[0]?.n).toBe(1);
    // A second visit the same day.
    await create({ person: p, state: "attended" });
    expect((await tallies(p))[0]?.n).toBe(2);
    // Unticked: one off, never below 0.
    await update(id, { state: "booked" });
    expect((await tallies(p))[0]?.n).toBe(1);
    await update(id, { state: "attended" });
    await update(id, { state: "booked" });
    expect((await tallies(p))[0]?.n).toBe(1);
  });

  it("taking off with nothing counted writes nothing", async () => {
    const p = await person();
    const id = await create({ person: p, state: "attended" });
    await rawSql.run("DELETE FROM core_person_tally WHERE person_id = ?", p);
    await update(id, { state: "booked" });
    expect(await tallies(p)).toEqual([]);
  });

  it("a bulk write is marked, and costs one tally statement however many records it writes", async () => {
    const people = await Promise.all(Array.from({ length: 30 }, () => person()));
    const { counted, tallyStatements } = counting();
    await invokeByName(
      "record.createMany",
      {
        object: VISIT,
        records: [...people, people[0]].map((p) => ({
          title: "Bulk",
          person: p,
          state: "attended",
        })),
      },
      context(admin, { db: counted }),
    );
    expect(tallyStatements()).toHaveLength(1);
    // The first person came twice in the one write.
    expect(await tallies(people[0] as string)).toEqual([
      { signal: `${ext}.attended`, day: today(), n: 2, bulk: 2 },
    ]);
    for (const p of people.slice(1)) {
      expect(await tallies(p)).toEqual([
        { signal: `${ext}.attended`, day: today(), n: 1, bulk: 1 },
      ]);
    }
  });

  it("a signal no longer counted loses its tallies", async () => {
    const id = extId("measdrop");
    await reconcile(manifest(id, { objects: OBJECTS, journeySignals: SIGNALS } as never));
    const p = await person();
    await invokeByName(
      "record.create",
      { object: `${id}.visit`, values: { title: "V", person: p, state: "attended" } },
      context(admin),
    );
    const mine = async () => (await tallies(p)).filter((r) => r.signal.startsWith(`${id}.`));
    expect(await mine()).toHaveLength(1);
    await reconcile(
      manifest(id, {
        objects: OBJECTS,
        journeySignals: { attended: { label: "Attended", object: "visit", enters: ["attended"] } },
      } as never),
    );
    expect(await mine()).toEqual([]);
  });
});

describe("the day a tally counts on", () => {
  const DAY = 86_400_000;
  const session = async (startsAt: string) =>
    (
      (await invokeByName(
        "record.create",
        { object: `${ext}.session`, values: { title: "S", startsAt } },
        context(admin),
      )) as { id: string }
    ).id;
  const dayOf = (iso: string) => localParts(iso, zone).date;

  it("a tick made a day late counts on the session's day, and taken back comes off that day", async () => {
    const p = await person();
    const yesterday = new Date(Date.now() - DAY).toISOString();
    const s = await session(yesterday);
    const id = await create({ person: p, session: s });
    // Today's visit too, so the take-off must find the right day.
    await create({
      person: p,
      state: "attended",
      session: await session(new Date().toISOString()),
    });
    await update(id, { state: "attended" });
    expect(await tallies(p)).toEqual([
      { signal: `${ext}.attended`, day: dayOf(yesterday), n: 1, bulk: 0 },
      { signal: `${ext}.attended`, day: today(), n: 1, bulk: 0 },
    ]);
    await update(id, { state: "booked" });
    expect(await tallies(p)).toEqual([
      { signal: `${ext}.attended`, day: dayOf(yesterday), n: 0, bulk: 0 },
      { signal: `${ext}.attended`, day: today(), n: 1, bulk: 0 },
    ]);
    // Nothing counted that day any more: a second take-off is nothing.
    await update(id, { state: "attended" });
    await update(id, { state: "booked" });
    expect((await tallies(p)).map((r) => r.n)).toEqual([0, 1]);
  });

  it("a bulk import of past attendance spreads over its sessions' days, in one statement", async () => {
    const p = await person();
    // Two sessions on one day at different moments (a minute apart, whichever way stays on that
    // day), and two on days of their own.
    const now = Date.now();
    const at = (ago: number, extra = 0) => new Date(now - ago * DAY + extra).toISOString();
    const minute = dayOf(at(3, 60_000)) === dayOf(at(3)) ? 60_000 : -60_000;
    const days = [at(3), at(3, minute), at(10), at(40)];
    const sessions = await Promise.all(days.map((d) => session(d)));
    const { counted, tallyStatements } = counting();
    await invokeByName(
      "record.import",
      {
        object: VISIT,
        records: sessions.map((s) => ({
          key: unique("k"),
          values: { title: "Past", person: p, state: "attended", session: s },
        })),
      },
      context(admin, { db: counted }),
    );
    expect(tallyStatements()).toHaveLength(1);
    const [three, , ten, forty] = days as [string, string, string, string];
    expect(await tallies(p)).toEqual(
      [
        { signal: `${ext}.attended`, day: dayOf(forty), n: 1, bulk: 1 },
        { signal: `${ext}.attended`, day: dayOf(ten), n: 1, bulk: 1 },
        { signal: `${ext}.attended`, day: dayOf(three), n: 2, bulk: 2 },
      ].sort((a, b) => a.day.localeCompare(b.day)),
    );
  });

  it("a signal with no day counts on the invocation's clock, a carried one included", async () => {
    const p = await person();
    const carried = new Date(Date.now() - 20 * DAY);
    await invokeByName(
      "record.create",
      { object: `${ext}.note`, values: { title: "N", person: p } },
      context(admin, { clock: () => carried }),
    );
    expect(await tallies(p)).toEqual([
      { signal: `${ext}.noted`, day: dayOf(carried.toISOString()), n: 1, bulk: 0 },
    ]);
  });

  it("checks the day a signal declares", () => {
    const signal = (extra: Record<string, unknown>) =>
      validateManifest({
        id: "measd",
        version: "1.0.0",
        contractVersion: 1,
        objects: OBJECTS,
        journeySignals: { a: { label: "A", object: "visit", enters: ["attended"], ...extra } },
      }).issues.map((i) => i.path);
    expect(signal({ counted: true, day: "at" })).toEqual([]);
    expect(signal({ day: "at" })).toEqual(["journeySignals.a.day"]);
    expect(signal({ counted: true, day: "title" })).toEqual(["journeySignals.a.day"]);
    expect(signal({ counted: true, day: "person.at" })).toEqual(["journeySignals.a.day"]);
  });
});

describe("erase and merge", () => {
  const answer = (personId: string, key: string, value: string, at: string) =>
    rawSql.run(
      "INSERT INTO core_person_answer (person_id, question_key, value, form_object, form_id, at) VALUES (?, ?, ?, 'forms.form', 'f1', ?)",
      personId,
      key,
      value,
      at,
    );
  const answers = async (personId: string) =>
    await rawSql.all<{ question_key: string; value: string; at: string }>(
      "SELECT question_key, value, at FROM core_person_answer WHERE person_id = ? ORDER BY question_key",
      personId,
    );

  it("erase deletes the Person's tallies and answers", async () => {
    const p = await person();
    await create({ person: p, state: "attended" });
    await answer(p, "experience", "New to it", new Date().toISOString());
    await invokeByName("person.erase", { id: p }, context(admin));
    expect(await tallies(p)).toEqual([]);
    expect(await answers(p)).toEqual([]);
  });

  it("merge adds the tallies and keeps the later answer, and counts nothing twice", async () => {
    const survivor = await person();
    const merged = await person();
    await create({ person: survivor, state: "attended" });
    await create({ person: merged, state: "attended" });
    await create({ person: merged, state: "attended" });
    // An earlier day only the duplicate has.
    await rawSql.run(
      "INSERT INTO core_person_tally (person_id, signal, day, n, bulk) VALUES (?, ?, '2026-01-05', 3, 3)",
      merged,
      `${ext}.attended`,
    );
    await answer(survivor, "experience", "New to it", "2026-06-01T00:00:00.000Z");
    await answer(merged, "experience", "Some", "2026-07-01T00:00:00.000Z");
    await answer(survivor, "goal", "Strength", "2026-08-01T00:00:00.000Z");
    await answer(merged, "goal", "Skills", "2026-05-01T00:00:00.000Z");

    await invokeByName("person.merge", { survivorId: survivor, mergedId: merged }, context(admin));
    const expected = [
      { signal: `${ext}.attended`, day: "2026-01-05", n: 3, bulk: 3 },
      { signal: `${ext}.attended`, day: today(), n: 3, bulk: 0 },
    ];
    expect(await tallies(survivor)).toEqual(expected);
    expect(await tallies(merged)).toEqual([]);
    expect((await answers(survivor)).map((a) => [a.question_key, a.value])).toEqual([
      ["experience", "Some"],
      ["goal", "Strength"],
    ]);
    expect(await answers(merged)).toEqual([]);

    // Merged again (a retry): refused or a no-op, and nothing is counted twice.
    await invokeByName(
      "person.merge",
      { survivorId: survivor, mergedId: merged },
      context(admin),
    ).catch(() => null);
    expect(await tallies(survivor)).toEqual(expected);
  });
});
