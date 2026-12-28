// The tools for tests, whole-workout results, body scans and goals (results-tools.ts, stage 172) on
// the test host: what each sends the host and works out from what comes back. Who may read or write
// one is the host's rule, on the real host: apps/runner/test/programs-results.test.ts.
import { createTestHost } from "@composable-os/sdk/testing";
import { beforeEach, describe, expect, it, vi } from "vitest";
import programs from "../index.ts";

const MEMBER = { kind: "customer", personId: "per_ada" } as never;
const ADA = "per_ada";
const ROW = "rec_row";
const SQUAT = "rec_squat";
const WEIGHT = "rec_weight";
const KEY = "a-key-made-by-the-screen";

/** A session done for time, so its workout has one result. */
const plan = {
  name: "Fast",
  blocks: [
    {
      label: "A",
      format: { kind: "forTime" },
      items: [
        {
          kind: "all",
          label: "A1",
          exercises: [{ exercise: SQUAT, sets: [{ kind: "reps", reps: 21 }] }],
        },
      ],
    },
  ],
};

type Values = Record<string, unknown>;
type Condition = { field: string; op: string; value: unknown };

/** The records both callers see: staff by record.*, the member by my.* (all of these are Ada's). */
function host(settings: Values = { bodyScans: true, memberScans: true }) {
  let made = 0;
  const kept = new Map<string, Map<string, Values>>([
    ["programs.test", new Map([[ROW, { name: "2 km row", measure: "time", better: "lower" }]])],
    ["programs.exercise", new Map([[SQUAT, { name: "Back squat", measure: "weight_reps" }]])],
    ["programs.bodynumber", new Map([[WEIGHT, { name: "Weight", unit: "kg", used: true }]])],
    [
      "programs.session",
      new Map([["ses_1", { name: "Fast", person: ADA, date: "2026-02-02", plan }]]),
    ],
  ]);
  const of = (object: string) => {
    const rows = kept.get(object) ?? new Map<string, Values>();
    kept.set(object, rows);
    return rows;
  };
  const meets = (id: string, values: Values, filter: unknown): boolean => {
    if (!filter) return true;
    const { and } = filter as { and?: unknown[] };
    if (and) return and.every((f) => meets(id, values, f));
    const { field, op, value } = filter as Condition;
    const held = field === "id" ? id : values[field];
    if (op === "in") return (value as unknown[]).includes(held);
    if (op === "lte") return String(held) <= String(value);
    return held === value;
  };
  const act = {
    get: ({ object, id }: never) => ({ id, values: of(object).get(id) }),
    list: ({ object, filter, sort }: never) => {
      const by = (sort as { field: string; direction: string } | undefined) ?? null;
      const items = [...of(object)]
        .filter(([id, values]) => meets(id, values, filter))
        .map(([id, values]) => ({ id, values }));
      if (by) {
        const order = by.direction === "desc" ? -1 : 1;
        items.sort(
          (a, b) => order * String(a.values[by.field]).localeCompare(String(b.values[by.field])),
        );
      }
      return { items, nextCursor: null };
    },
    create: ({ object, values }: never) => {
      const id = `rec_made${++made}`;
      of(object).set(id, { person: ADA, ...(values as Values) });
      return { id, values: of(object).get(id) };
    },
    update: ({ object, id, values }: never) => {
      of(object).set(id, { ...of(object).get(id), ...(values as Values) });
      return { id, values: of(object).get(id) };
    },
    delete: ({ object, id }: never) => {
      of(object).delete(id);
      return {};
    },
  };
  const operations = Object.fromEntries(
    Object.entries(act).flatMap(([name, run]) => [
      [`my.${name}`, run],
      [`record.${name}`, run],
    ]),
  );
  const h = createTestHost(programs, {
    validate: { knownObjects: ["bookings.classtype"] },
    operations: {
      ...(operations as object),
      "settings.timezone": () => ({ timezone: "Australia/Sydney", chosen: true }),
      "extensionSettings.mine": () => ({ values: settings }),
      "record.adultMayKeep": () => ({ may: true }),
    },
  });
  const member = <T>(tool: string, input: Values = {}) =>
    h.runTool<T>(tool, input, { caller: MEMBER });
  const coach = <T>(tool: string, input: Values = {}) => h.runTool<T>(tool, input);
  return { member, coach, rows: (object: string) => [...of(object).values()] };
}

interface Tests {
  tests: { best: { text: string } | null; latest: { text: string } | null; results: unknown[] }[];
}
interface Goals {
  goals: { id: string; words: string; percent: number | null; reachedOn: string | null }[];
}
interface Scans {
  state: string;
  mayAdd: boolean;
  scans: { id: string; numbers: { name: string; value: number }[] }[];
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"], now: new Date("2026-03-02T01:00:00Z") });
  return () => vi.useRealTimers();
});

describe("tests and results", () => {
  it("resultSave keeps one a day; tests marks the faster time as the best; resultRemove takes one back", async () => {
    const h = host();
    await h.member("resultSave", { testId: ROW, value: 522, date: "2026-01-05" });
    await h.coach("resultSave", { testId: ROW, personId: ADA, value: 530, date: "2026-02-20" });
    const last = await h.coach<{ id: string; recordedAs: string }>("resultSave", {
      testId: ROW,
      personId: ADA,
      value: 528,
      date: "2026-02-20",
    });
    expect(last.recordedAs).toBe("staff");
    const [row] = (await h.member<Tests>("tests")).tests;
    expect(row).toMatchObject({ best: { text: "8:42" }, latest: { text: "8:48" } });
    expect(row?.results).toHaveLength(2);
    // Changed by the member, it is theirs: the coach is named on it no more.
    await h.member("resultSave", { testId: ROW, value: 528, date: "2026-02-20" });
    expect(h.rows("programs.result")[1]).toMatchObject({
      recordedAs: "self",
      recordedBy: null,
      recordedByName: null,
    });
    expect(await h.coach("resultRemove", { resultId: last.id })).toEqual({
      removed: true,
      waiting: false,
    });
    expect(h.rows("programs.result")).toHaveLength(1);
  });

  it("workoutResult has a session's time, the weight used and how it was done", async () => {
    const h = host();
    expect(await h.member("workoutResult", { sessionId: "ses_1" })).toMatchObject({
      measure: "time",
      result: null,
    });
    await h.member("resultSave", {
      sessionId: "ses_1",
      value: 615,
      weightUsed: "43 kg",
      scaling: "changed",
    });
    expect(await h.member("workoutResult", { sessionId: "ses_1" })).toMatchObject({
      result: { text: "10:15", weightUsed: "43 kg", scaling: "changed" },
      last: null,
    });
  });
});

describe("body scans", () => {
  it("are turned on by a person, an assistant's change waiting for one", () => {
    for (const name of ["bodyScans", "memberScans"] as const) {
      expect(programs.settings?.[name]).toMatchObject({ default: false, personApproves: true });
    }
  });

  const scan = { key: KEY, numbers: [{ id: WEIGHT, value: 68.4 }] };

  it("are added by either, read with the names they had, and deleted by either", async () => {
    const h = host();
    await h.member("scanAdd", scan);
    await h.coach("clientScanAdd", { ...scan, personId: ADA, date: "2026-02-01" });
    const read = await h.member<Scans>("scans");
    expect(read).toMatchObject({ state: "on", mayAdd: true });
    expect(read.scans.map((s) => s.numbers[0])).toMatchObject([
      { name: "Weight", unit: "kg", value: 68.4 },
      { name: "Weight", unit: "kg", value: 68.4 },
    ]);
    await h.member("scanRemove", { scanId: read.scans[0]?.id });
    await h.coach("clientScanRemove", { scanId: read.scans[1]?.id });
    expect(h.rows("programs.scan")).toHaveLength(0);
  });

  it("are refused while the gym has them off, and a member's own until it lets members", async () => {
    const off = host({});
    expect(await off.member("scans")).toMatchObject({ state: "off", mayAdd: false });
    await expect(off.coach("clientScanAdd", { ...scan, personId: ADA })).rejects.toThrow(
      /turned off/,
    );
    await expect(host({ bodyScans: true }).member("scanAdd", scan)).rejects.toThrow(
      /Your coach adds/,
    );
  });
});

describe("goals", () => {
  it("a number is set by the member, counted from their results and reached by reaching it", async () => {
    const h = host();
    await h.member("resultSave", { testId: ROW, value: 540, date: "2026-01-05" });
    await h.member("targetSave", { key: KEY, testId: ROW, target: 500 });
    await h.member("resultSave", { testId: ROW, value: 520, date: "2026-02-01" });
    expect((await h.member<Goals>("targets")).goals[0]).toMatchObject({
      words: "2 km row in 8:20",
      percent: 50,
      reachedOn: null,
    });
    await h.member("resultSave", { testId: ROW, value: 498, date: "2026-02-20" });
    const [goal] = (await h.member<Goals>("targets")).goals;
    expect(goal).toMatchObject({ percent: 100, reachedOn: "2026-02-20" });
    await h.member("targetRemove", { goalId: goal?.id });
    expect((await h.member<Goals>("targets")).goals).toEqual([]);
  });

  it("clientTargetSave sets one in words, and clientTargetRemove takes it back", async () => {
    const h = host();
    await h.coach("clientTargetSave", { personId: ADA, key: KEY, words: "Hike with my kids" });
    const [goal] = (await h.coach<Goals>("targets", { personId: ADA })).goals;
    expect(goal).toMatchObject({ words: "Hike with my kids", percent: null });
    await h.coach("clientTargetRemove", { goalId: goal?.id });
    expect(h.rows("programs.target")).toHaveLength(0);
  });
});
