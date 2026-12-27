// Tests, whole-workout results, body scans and goals (stage 172) in the real host and sandbox: a
// lower time is best, a percentage of a best is kilos for the member too, the same workout finds
// its last result, a goal is reached by reaching it, and a body scan is read by its person and the
// coach they are with now and by nobody else, whatever they ask with.
import { type ActingUser, type CustomerPrincipal, newId } from "@composable-os/core";
import { beforeAll, describe, expect, it } from "vitest";
import type { Layout } from "../../../packs/programs/layout.ts";
import { rawSql } from "./database.ts";
import { createAdmin } from "./helpers.ts";
import {
  ASSIGNMENT,
  as,
  create,
  createCustomer,
  EXERCISE,
  installPrograms,
  PROGRAM,
  refusal,
  run,
  SESSION,
  staff,
} from "./programs-fixture.ts";

const TEST = "programs.test";
const RESULT = "programs.result";
const SCAN = "programs.scan";
const NUMBER = "programs.bodynumber";

interface Page {
  items: { id: string; values: Record<string, unknown> }[];
}
interface Result {
  id: string;
  date: string;
  value: number;
  text: string;
  weightUsed: string | null;
  scaling: string | null;
  recordedByName: string | null;
}
interface Tests {
  tests: {
    id: string;
    name: string;
    mayAdd: boolean;
    best: Result | null;
    latest: Result | null;
    next: string | null;
    results: Result[];
  }[];
  workouts: { name: string; best: Result; results: Result[] }[];
}
interface Scans {
  state: string;
  mayAdd: boolean;
  numbers: { id: string; name: string; unit: string | null }[];
  scans: { id: string; date: string; numbers: { name: string; value: number }[] }[];
}
interface Goals {
  goals: {
    id: string;
    words: string;
    percent: number | null;
    now: number | null;
    reachedOn: string | null;
    setByName: string | null;
  }[];
}

/** A number no record but a scan holds, so finding it anywhere else is a leak. */
const WEIGHT = 83.61;
let admin: ActingUser;
let coach: ActingUser; // the coach role, Ana's coach
let desk: ActingUser; // an ordinary staff account who coaches nobody
let ana: CustomerPrincipal;
let bea: CustomerPrincipal;
let kid: CustomerPrincipal;
let assignment: string;
let deadlift: string;
let burpee: string;
let row: string;
let pullups: string;

async function account(name: string) {
  const id = newId("user");
  const now = new Date().toISOString();
  await rawSql.run(
    "INSERT INTO core_user (id, name, email, email_verified, created_at, updated_at, role) VALUES (?, ?, ?, TRUE, ?, ?, 'member')",
    id,
    name,
    `${id}@example.com`,
    now,
    now,
  );
  return { id, email: `${id}@example.com`, name, role: "member" } as ActingUser;
}
const settings = (values: Record<string, unknown>) =>
  run("extensionSettings.update", { extension: "programs", values }, staff(admin));
const tests = (who: CustomerPrincipal) => run<Tests>("x.programs.tests", {}, as(who));
const scans = (who: CustomerPrincipal) => run<Scans>("x.programs.scans", {}, as(who));
const clientScans = (who: ActingUser, extra = {}) =>
  run<Scans>("x.programs.scans", { personId: ana.personId }, staff(who, extra));
const goals = (who: CustomerPrincipal) =>
  run<Goals>("x.programs.targets", {}, as(who)).then((g) => g.goals);
const save = (who: CustomerPrincipal, input: Record<string, unknown>) =>
  run<Result>("x.programs.resultSave", input, as(who));
const said = async (call: Promise<unknown>) => (await refusal(call)).message;

/** Straight sets at 70% of a best, then the same work for time, twice. */
const layout = (): Layout => ({
  weeks: Array.from({ length: 2 }, () => ({
    sessions: [
      {
        name: "Heavy and fast",
        day: 1,
        blocks: [
          {
            label: "A",
            items: [
              {
                kind: "all" as const,
                label: "A1",
                exercises: [
                  { exercise: deadlift, sets: [{ kind: "reps" as const, reps: 5, percent: 70 }] },
                ],
              },
            ],
          },
          {
            label: "B",
            format: { kind: "forTime" as const, cap: 15 },
            items: [
              {
                kind: "all" as const,
                label: "B1",
                exercises: [{ exercise: burpee, sets: [{ kind: "reps" as const, reps: 50 }] }],
              },
            ],
          },
        ],
      },
    ],
  })),
});

beforeAll(async () => {
  admin = await createAdmin();
  await installPrograms(admin);
  coach = await account("Tess Walker");
  await run("user.setPackRole", { id: coach.id, role: "programs.staffmember" }, staff(admin));
  coach = { ...coach, role: "viewer" };
  desk = await account("Desk");
  ana = await createCustomer(admin, "ana", "Ana");
  bea = await createCustomer(admin, "bea", "Bea");
  kid = await createCustomer(admin, "kid", "Kid");
  await run(
    "person.birthDate.set",
    { personId: kid.personId, birthDate: `${new Date().getUTCFullYear() - 12}-01-01` },
    staff(admin),
  );
  deadlift = await create(admin, EXERCISE, { name: "Deadlift", measure: "weight_reps" });
  burpee = await create(admin, EXERCISE, { name: "Burpee", measure: "reps" });
  row = await create(admin, TEST, {
    name: "2 km row",
    measure: "time",
    better: "lower",
    againEvery: 12,
  });
  pullups = await create(admin, TEST, { name: "Max pull-ups", measure: "reps", coachesOnly: true });
  const program = await create(admin, PROGRAM, {
    title: "Coached",
    kind: "client",
    layout: layout(),
  });
  await run("record.publish", { object: PROGRAM, id: program }, staff(admin));
  assignment = (
    await run<{ assignmentId: string }>(
      "x.programs.assign",
      { programId: program, personId: ana.personId, startDate: "2026-12-07" },
      staff(admin),
    )
  ).assignmentId;
  await run(
    "record.update",
    { object: ASSIGNMENT, id: assignment, values: { coach: coach.id } },
    staff(admin),
  );
}, 180_000);

const sessionsOf = async (who: CustomerPrincipal) =>
  (
    await run<Page>(
      "my.list",
      { object: SESSION, sort: { field: "date", direction: "asc" } },
      as(who),
    )
  ).items.map((s) => s.id);

describe("tests", () => {
  it("a time is best when it is lowest, and the next one is weeks after the latest", async () => {
    await save(ana, { testId: row, value: 522, date: "2026-11-02" });
    await save(ana, { testId: row, value: 501.5, date: "2026-12-07" });
    await save(ana, { testId: row, value: 515, date: "2026-12-08", note: "Tired" });
    const found = (await tests(ana)).tests.find((t) => t.id === row);
    expect(found?.best?.text).toBe("8:21.5");
    expect(found?.latest?.text).toBe("8:35");
    expect(found?.next).toBe("2027-03-01");
    expect(found?.results.map((r) => r.value)).toEqual([522, 501.5, 515]);
    // Nobody else's.
    expect((await tests(bea)).tests.find((t) => t.id === row)?.results).toEqual([]);
  });

  it("one result a test a day: saving again changes it, two at once keep one", async () => {
    const day = { testId: row, date: "2026-10-05" };
    await Promise.all([save(ana, { ...day, value: 560 }), save(ana, { ...day, value: 560 })]);
    const saved = await save(ana, { ...day, value: 555 });
    const found = (await tests(ana)).tests.find((t) => t.id === row);
    expect(found?.results.filter((r) => r.date === "2026-10-05").map((r) => r.value)).toEqual([
      555,
    ]);
    expect(await run("x.programs.resultRemove", { resultId: saved.id }, as(ana))).toEqual({
      removed: true,
      waiting: false,
    });
    expect((await tests(ana)).tests.find((t) => t.id === row)?.results).toHaveLength(3);
    // Undo, and a second thought: the day of a deleted one takes a result again.
    const again = await save(ana, { ...day, value: 555 });
    expect((await tests(ana)).tests.find((t) => t.id === row)?.results).toHaveLength(4);
    await run("x.programs.resultRemove", { resultId: again.id }, as(ana));
  });

  it("a test only coaches add to takes the coach's result and refuses the member's", async () => {
    expect((await tests(ana)).tests.find((t) => t.id === pullups)?.mayAdd).toBe(false);
    expect(await said(save(ana, { testId: pullups, value: 9 }))).toContain("Your coach adds");
    // Nor round the tool, by the record itself.
    const direct = await refusal(
      run(
        "my.create",
        { object: RESULT, values: { label: "x", test: pullups, value: 9 } },
        as(ana),
      ),
    );
    expect(direct.code).toBe("unknown_operation");
    const theirs = await run<Result>(
      "x.programs.resultSave",
      { testId: pullups, value: 9, personId: ana.personId, date: "2026-12-08" },
      staff(coach),
    );
    expect(theirs).toMatchObject({ text: "9 reps", recordedByName: "Tess Walker" });
    // Nor may she delete it: she could not put it back.
    expect(await said(run("x.programs.resultRemove", { resultId: theirs.id }, as(ana)))).toContain(
      "Only your coach",
    );
    expect((await tests(ana)).tests.find((t) => t.id === pullups)?.results).toHaveLength(1);
    // Not for someone they don't coach.
    const refused = await refusal(
      run(
        "x.programs.resultSave",
        { testId: pullups, value: 9, personId: bea.personId },
        staff(coach),
      ),
    );
    expect(refused.code).toMatch(/not_found|forbidden|extension_error/);
  });

  it("a coach's result the member changes is the member's, with the coach's name gone", async () => {
    const day = { testId: row, date: "2026-09-07" };
    const theirs = await run<Result>(
      "x.programs.resultSave",
      { ...day, value: 570, personId: ana.personId },
      staff(coach),
    );
    expect(theirs.recordedByName).toBe("Tess Walker");
    const hers = await save(ana, { ...day, value: 565 });
    expect(hers).toMatchObject({ id: theirs.id, value: 565, recordedByName: null });
    const kept = await run<{ values: Record<string, unknown> }>(
      "record.get",
      { object: RESULT, id: theirs.id },
      staff(admin),
    );
    expect(kept.values.recordedBy ?? null).toBeNull();
    await run("x.programs.resultRemove", { resultId: hers.id }, as(ana));
  });

  it("no result of a day still to come, and only numbers the measure takes", async () => {
    expect(await said(save(ana, { testId: row, value: 500, date: "2099-01-01" }))).toContain(
      "before it",
    );
    expect(await said(save(ana, { testId: row }))).toContain("Give the result");
  });
});

describe("a whole workout", () => {
  it("keeps its time, weight and how it was done, and shows it the next time", async () => {
    const [first, second] = await sessionsOf(ana);
    const empty = await run("x.programs.workoutResult", { sessionId: first }, as(ana));
    expect(empty).toEqual({ measure: "time", result: null, last: null });
    await save(ana, { sessionId: first, value: 341, weightUsed: "43 kg", scaling: "changed" });
    await save(ana, { sessionId: first, value: 335, weightUsed: "43 kg", scaling: "changed" });
    const next = await run<{ result: Result | null; last: Result | null }>(
      "x.programs.workoutResult",
      { sessionId: second },
      as(ana),
    );
    expect(next.result).toBeNull();
    expect(next.last).toMatchObject({ text: "5:35", weightUsed: "43 kg", scaling: "changed" });
    expect((await tests(ana)).workouts).toMatchObject([
      { name: "Heavy and fast", results: [{ value: 335 }] },
    ]);
    expect((await refusal(save(bea, { sessionId: first, value: 1 }))).code).toMatch(
      /not_found|extension_error/,
    );
  });
});

describe("a percentage of a best", () => {
  it("is kilos to the member and to the coach, rounded to the gym's plates", async () => {
    const [first, second] = await sessionsOf(ana);
    const loads = async () => {
      const read = await run<{ exercises: { name: string; loads?: { kg: number }[] }[] }>(
        "x.programs.sessionGet",
        { sessionId: second },
        as(ana),
      );
      return read.exercises.find((e) => e.name === "Deadlift")?.loads;
    };
    expect(await loads()).toBeUndefined();
    await run(
      "x.programs.logAdd",
      { sessionId: first, item: "A1", setNumber: 1, actual: { reps: 1, load: 102.5 } },
      as(ana),
    );
    expect(await loads()).toEqual([{ percent: 70, kg: 72.5 }]);
    const stands = await run<{ exercises: { loads: unknown }[] }>(
      "x.programs.standing",
      { personId: ana.personId, exercises: [{ exerciseId: deadlift, percents: [70] }] },
      staff(coach),
    );
    expect(stands.exercises[0]?.loads).toEqual([{ percent: 70, kg: 72.5 }]);
    await settings({ plateStep: "5" });
    expect(await loads()).toEqual([{ percent: 70, kg: 70 }]);
    await settings({ plateStep: null });
  });
});

describe("goals", () => {
  it("a number is reached by reaching it, and stays in the list", async () => {
    const set = (who: CustomerPrincipal, input: Record<string, unknown>) =>
      run("x.programs.targetSave", input, as(who));
    expect(
      await said(set(ana, { key: "goal_low_0001", exerciseId: deadlift, target: 100 })),
    ).toContain("already done 102.5 kg");
    const goal = { key: "goal_lift_001", exerciseId: deadlift, target: 110, by: "2099-06-30" };
    await set(ana, goal);
    await set(ana, goal);
    expect(await goals(ana)).toMatchObject([
      { words: "Deadlift 110 kg", percent: 0, now: 102.5, reachedOn: null },
    ]);
    const [first, second] = await sessionsOf(ana);
    const lift = (sessionId: string | undefined, load: number) =>
      run(
        "x.programs.logAdd",
        { sessionId, item: "A1", setNumber: 1, actual: { reps: 1, load } },
        as(ana),
      );
    await lift(second, 107.5);
    expect((await goals(ana))[0]).toMatchObject({ percent: 66, reachedOn: null });
    await lift(second, 110);
    expect((await goals(ana))[0]).toMatchObject({ percent: 100, reachedOn: "2026-12-14" });
    expect(first).toBeTruthy();
  });

  it("in words: set by the coach, done when the member says so, read by those two alone", async () => {
    const words = "Walk the coast track";
    const input = { key: "goal_walk_001", words, personId: ana.personId };
    await run("x.programs.clientTargetSave", input, staff(coach));
    const mine = (await goals(ana)).find((g) => g.words === words);
    expect(mine).toMatchObject({ percent: null, reachedOn: null, setByName: "Tess Walker" });
    await run("x.programs.targetSave", { goalId: mine?.id, done: true }, as(ana));
    const read = async (who: ActingUser, extra = {}) =>
      JSON.stringify(
        await run<Goals>("x.programs.targets", { personId: ana.personId }, staff(who, extra)),
      );
    expect(await read(coach)).toContain(words);
    for (const who of [admin, desk]) expect(await read(who)).not.toContain(words);
    expect(await read(coach, { actor: "assistant" })).not.toContain(words);
    expect(await goals(bea)).toEqual([]);
    // The coach takes back one they set, for good.
    const wrong = "Swim the bay";
    await run(
      "x.programs.clientTargetSave",
      { ...input, key: "goal_swim_001", words: wrong },
      staff(coach),
    );
    const swim = (await goals(ana)).find((g) => g.words === wrong);
    await run("x.programs.clientTargetRemove", { goalId: swim?.id }, staff(coach));
    expect((await goals(ana)).map((g) => g.words)).not.toContain(wrong);
    for (const who of [admin, desk]) {
      expect(
        (
          await refusal(
            run("x.programs.clientTargetSave", { ...input, key: "goal_x_0001" }, staff(who)),
          )
        ).code,
      ).toMatch(/forbidden|extension_error/);
    }
  });
});

describe("body scans", () => {
  let weight: string;
  const add = (who: CustomerPrincipal, input: Record<string, unknown> = {}) =>
    run("x.programs.scanAdd", { key: "scan_ana_0001", numbers: read(), ...input }, as(who));
  const read = (value = WEIGHT) => [{ id: weight, value }];
  const clientAdd = (who: ActingUser, input: Record<string, unknown> = {}, extra = {}) =>
    run(
      "x.programs.clientScanAdd",
      { key: "scan_tess_001", personId: ana.personId, numbers: read(), ...input },
      staff(who, extra),
    );

  it("are off until the gym turns them on, and the member adds none until it says so", async () => {
    const page = await run<Page>("record.list", { object: NUMBER, limit: 50 }, staff(admin));
    weight = page.items.find((n) => n.values.name === "Weight")?.id ?? "";
    expect(await scans(ana)).toMatchObject({ state: "off", mayAdd: false, scans: [] });
    expect(await said(clientAdd(coach))).toContain("turned off");
    // A person turns them on: an assistant's or an MCP client's change waits, an admin's own too.
    for (const actor of ["assistant", "mcp"] as const) {
      for (const values of [{ bodyScans: true }, { memberScans: true }]) {
        const waits = await refusal(
          run(
            "extensionSettings.update",
            { extension: "programs", values },
            staff(admin, { actor }),
          ),
        );
        expect(waits.code).toBe("pending_approval");
      }
    }
    expect(await scans(ana)).toMatchObject({ state: "off", mayAdd: false });
    await settings({ bodyScans: true });
    const now = await scans(ana);
    expect(now).toMatchObject({ state: "on", mayAdd: false });
    expect(now.numbers.map((n) => n.name)).toEqual(["Weight", "Body fat", "Muscle"]);
    expect(await said(add(ana))).toContain("Your coach adds");
  });

  it("the coach adds one, once however many times it is sent; the member reads it", async () => {
    await clientAdd(coach, { date: "2026-10-05" });
    await clientAdd(coach, { date: "2026-10-05" });
    await clientAdd(coach, { key: "scan_tess_002", date: "2026-12-07", numbers: read(81.2) });
    expect((await scans(ana)).scans.map((s) => [s.date, s.numbers[0]?.value])).toEqual([
      ["2026-10-05", WEIGHT],
      ["2026-12-07", 81.2],
    ]);
    expect((await clientScans(coach)).scans).toHaveLength(2);
  });

  it("nobody else reads one: not an admin, the desk, an assistant, a list, search or the audit log", async () => {
    for (const who of [admin, desk]) {
      expect(await clientScans(who)).toEqual({
        state: "closed",
        mayAdd: false,
        numbers: [],
        scans: [],
      });
      expect((await refusal(clientAdd(who, { key: "scan_no_0001" }))).code).toMatch(
        /forbidden|extension_error/,
      );
      const page = await run<Page>("record.list", { object: SCAN }, staff(who)).catch(() => ({
        items: [],
      }));
      expect(page.items).toEqual([]);
    }
    for (const actor of ["assistant", "mcp"] as const) {
      expect((await clientScans(coach, { actor }).catch(() => ({ scans: [] }))).scans).toEqual([]);
      expect((await refusal(clientAdd(coach, { key: "scan_ai_0001" }, { actor }))).code).toMatch(
        /forbidden|extension_error/,
      );
    }
    expect((await scans(bea)).scans).toEqual([]);
    for (const table of ["core_audit", "core_audit_changes"]) {
      const kept = await rawSql.all<Record<string, unknown>>(`SELECT * FROM ${table}`);
      expect(JSON.stringify(kept)).not.toContain(String(WEIGHT));
    }
  });

  it("the coach deletes one added by mistake, under the cautious policy too", async () => {
    const wrong = { key: "scan_tess_003", date: "2026-11-02" };
    await clientAdd(coach, wrong);
    const added = (await clientScans(coach)).scans.find((s) => s.date === wrong.date);
    const policy = (value: string) =>
      rawSql.run("UPDATE core_settings SET value = ? WHERE key = 'approval_policy'", value);
    const before = await rawSql.all<{ value: unknown }>(
      "SELECT value FROM core_settings WHERE key = 'approval_policy'",
    );
    await policy(JSON.stringify({ preset: "cautious" }));
    try {
      await run("x.programs.clientScanRemove", { scanId: added?.id }, staff(coach));
    } finally {
      const was = before[0]?.value;
      await policy(typeof was === "string" ? was : JSON.stringify(was));
    }
    expect((await scans(ana)).scans.map((s) => s.date)).toEqual(["2026-10-05", "2026-12-07"]);
  });

  it("nobody under 18 has any", async () => {
    await settings({ memberScans: true });
    expect(await scans(kid)).toMatchObject({ state: "child", mayAdd: false });
    expect((await refusal(add(kid))).code).toMatch(/forbidden|extension_error/);
    await add(ana, { date: "2026-12-08" });
    expect((await scans(ana)).scans).toHaveLength(3);
  });

  it("the member deletes one for good; the coach reads none once the coaching ends", async () => {
    const [first] = (await scans(ana)).scans;
    expect(
      (await refusal(run("x.programs.scanRemove", { scanId: first?.id }, as(bea)))).code,
    ).toMatch(/not_found|extension_error/);
    await run("x.programs.scanRemove", { scanId: first?.id }, as(ana));
    expect((await scans(ana)).scans.map((s) => s.date)).toEqual(["2026-12-07", "2026-12-08"]);
    const [next] = (await clientScans(coach)).scans;
    await run(
      "record.update",
      { object: ASSIGNMENT, id: assignment, values: { state: "ended" } },
      staff(admin),
    );
    expect(await clientScans(coach)).toMatchObject({ state: "closed", scans: [] });
    expect(
      (await refusal(run("x.programs.clientScanRemove", { scanId: next?.id }, staff(coach)))).code,
    ).toMatch(/not_found|forbidden|extension_error/);
    // Hers still, and hers to delete when the gym turns scans off again.
    await settings({ bodyScans: false });
    expect((await scans(ana)).scans).toHaveLength(2);
    await run("x.programs.scanRemove", { scanId: next?.id }, as(ana));
    expect((await scans(ana)).scans).toHaveLength(1);
  });
});
