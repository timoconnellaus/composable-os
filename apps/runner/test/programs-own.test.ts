// A member's own workouts (stage 143) in the real host and sandbox: a member with no plan, no
// program and no coach starts one, ticks sets, finishes and keeps it; a save sent twice, late or
// two at once changes nothing it should not; only they and the coach they are with now read it,
// by any operation, tool or list; and erasing them removes it.
import { type ActingUser, type CustomerPrincipal, newId } from "@composable-os/core";
import { beforeAll, describe, expect, it } from "vitest";
import { rawSql } from "./database.ts";
import { createAdmin } from "./helpers.ts";
import {
  ASSIGNMENT,
  as,
  create,
  createCustomer,
  EXERCISE,
  installPrograms,
  LOG,
  PROGRAM,
  refusal,
  run,
  SESSION,
  staff,
  twoWeeks,
} from "./programs-fixture.ts";

interface Page {
  items: { id: string; values: Record<string, unknown> }[];
}
interface Item {
  exercise: string;
  name: string | null;
  measure: string;
  sets: Record<string, unknown>[];
}
interface Training {
  today: string;
  allowed: boolean;
  ownExercises: boolean;
  goal: { perWeek: number; thisWeek: number; weeksInARow: number };
  workouts: { key: string; name: string; lastDone: string | null; exercises: Item[] }[];
  open: { id: string; key: string; name: string; state: string; exercises: Item[] }[];
  done: { id: string; key: string; name: string; date: string; exercises: Item[] }[];
}
interface Bank {
  exercises: {
    id: string;
    name: string;
    own: boolean;
    last: Record<string, number>[];
    best: Record<string, number | null> | null;
  }[];
}

const WORD = "Zercher";
let admin: ActingUser;
let coach: ActingUser; // the coach role, Ana's coach
let trainer: ActingUser; // an ordinary staff account who coaches Bea
let other: ActingUser; // an ordinary staff account who coaches nobody
let ana: CustomerPrincipal;
let bea: CustomerPrincipal;
let bank: { pike: string; row: string };
let assignment: string;
let clock = Date.now();
const tick = () => {
  clock += 1000;
  return clock;
};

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
const training = (who: CustomerPrincipal) => run<Training>("x.programs.ownTraining", {}, as(who));
const save = (who: CustomerPrincipal, input: Record<string, unknown>) =>
  run<{ id: string; saved: boolean; exercises: string[] }>(
    "x.programs.ownSave",
    { changedAt: tick(), state: "started", ...input },
    as(who),
  );
const listed = (object: string, who: ActingUser) =>
  run<Page>("record.list", { object, limit: 200 }, staff(who)).then((p) => p.items);
const settings = (values: Record<string, unknown>) =>
  run("extensionSettings.update", { extension: "programs", values }, staff(admin));

beforeAll(async () => {
  admin = await createAdmin();
  await installPrograms(admin);
  coach = await account("Tess Walker");
  await run("user.setPackRole", { id: coach.id, role: "programs.staffmember" }, staff(admin));
  coach = { ...coach, role: "viewer" };
  trainer = await account("Kai Mercer");
  other = await account("Desk");
  ana = await createCustomer(admin, "ana", "Ana");
  bea = await createCustomer(admin, "bea", "Bea");
  bank = {
    pike: await create(admin, EXERCISE, { name: "Pike press", measure: "reps" }),
    row: await create(admin, EXERCISE, { name: "Ring row", measure: "weight_reps" }),
  };
}, 180_000);

describe("a member with no plan, no program and no coach", () => {
  let today: string;
  let first: string;
  const workout = "wk_first_0001";
  const carry = { key: "ex_carry_0001", name: `${WORD} carry`, measure: "distance" };

  it("starts from nothing: allowed, a goal of three, an empty list", async () => {
    const t = await training(ana);
    today = t.today;
    expect(t).toMatchObject({
      allowed: true,
      ownExercises: true,
      goal: { perWeek: 3, thisWeek: 0, weeksInARow: 0 },
      workouts: [],
      open: [],
      done: [],
    });
  });

  it("saves it as it goes, with an exercise the gym doesn't have", async () => {
    const saved = await save(ana, {
      key: workout,
      name: "New workout",
      date: today,
      startedAt: new Date().toISOString(),
      exercises: [
        {
          exerciseId: bank.row,
          sets: [
            { reps: 8, load: 40, done: true },
            { reps: 8, load: 40 },
          ],
        },
        { own: carry, sets: [{ metres: 20 }] },
      ],
    });
    first = saved.id;
    expect(saved.saved).toBe(true);
    const t = await training(ana);
    expect(t.open).toHaveLength(1);
    expect(t.open[0]).toMatchObject({
      key: workout,
      state: "started",
      exercises: [
        {
          name: "Ring row",
          sets: [
            { reps: 8, load: 40, done: true },
            { reps: 8, load: 40 },
          ],
        },
        { name: `${WORD} carry`, measure: "distance", sets: [{ metres: 20 }] },
      ],
    });
    // Not a workout done yet: the goal counts finished ones.
    expect(t.goal.thisWeek).toBe(0);
  });

  it("ticks, un-ticks, changes and reorders, and finishes", async () => {
    const base = { key: workout, name: "Tuesday workout", date: today };
    const own = { own: carry, sets: [{ metres: 25, done: true }] };
    const row = {
      exerciseId: bank.row,
      sets: [
        { reps: 8, load: 42.5, done: true },
        { reps: 6, load: 45, done: true },
      ],
    };
    await save(ana, { ...base, exercises: [own, row] });
    await save(ana, { ...base, exercises: [own, { ...row, sets: [row.sets[0]] }] });
    await save(ana, { ...base, state: "done", minutes: 42, exercises: [own, row] });
    const logs = await rawSql.all<{ item: string; n: number }>(
      "SELECT item, set_number AS n FROM x_programs_log WHERE session = ? AND deleted_at IS NULL ORDER BY item, set_number",
      first,
    );
    expect(logs.map((l) => `${l.item}/${Number(l.n)}`)).toEqual(["A1/1", "A2/1", "A2/2"]);
    const t = await training(ana);
    expect(t.open).toEqual([]);
    expect(t.done[0]).toMatchObject({ key: workout, name: "Tuesday workout", date: today });
    expect(t.done[0]?.exercises.map((e) => e.name)).toEqual([`${WORD} carry`, "Ring row"]);
    expect(t.goal.thisWeek).toBe(1);
  });

  it("an older save arriving late, or the same one twice, changes nothing", async () => {
    const late = await run<{ saved: boolean }>(
      "x.programs.ownSave",
      {
        key: workout,
        changedAt: 5,
        state: "started",
        name: "Old",
        date: today,
        exercises: [{ exerciseId: bank.pike, sets: [{ reps: 1, done: true }] }],
      },
      as(ana),
    );
    expect(late.saved).toBe(false);
    const again = {
      key: "wk_twice_0001",
      changedAt: tick(),
      state: "done",
      name: "Twice",
      date: today,
      exercises: [{ exerciseId: bank.pike, sets: [{ reps: 5, done: true }] }],
    };
    const both = await Promise.all([
      run<{ id: string }>("x.programs.ownSave", again, as(ana)),
      run<{ id: string }>("x.programs.ownSave", again, as(ana)),
    ]);
    expect(both[0]?.id).toBe(both[1]?.id);
    const t = await training(ana);
    expect(t.done.map((d) => d.name).sort()).toEqual(["Tuesday workout", "Twice"]);
    const rows = await rawSql.all(
      "SELECT id FROM x_programs_log WHERE session = ? AND deleted_at IS NULL",
      both[0]?.id ?? "",
    );
    expect(rows).toHaveLength(1);
  });

  it("the picker has the bank and their own, with last time and bests", async () => {
    const b = await run<Bank>("x.programs.ownBank", {}, as(ana));
    const row = b.exercises.find((e) => e.id === bank.row);
    expect(row).toMatchObject({
      own: false,
      best: { load: 45, reps: 8 },
      last: [
        { reps: 8, load: 42.5 },
        { reps: 6, load: 45 },
      ],
    });
    expect(b.exercises.filter((e) => e.own).map((e) => e.name)).toEqual([`${WORD} carry`]);
    const theirs = await run<Bank>("x.programs.ownBank", {}, as(bea));
    expect(theirs.exercises.map((e) => e.name).sort()).toEqual(["Pike press", "Ring row"]);
    // Without the workout under way: nothing before it to beat.
    const before = await run<Bank>("x.programs.ownBank", { exceptKey: workout }, as(ana));
    expect(before.exercises.find((e) => e.id === bank.row)?.best).toBeNull();
  });

  it("history and progress count it with the rest", async () => {
    const p = await run<{
      exercises: { name: string | null; best: Record<string, number | null> }[];
      tally: { thisWeek: number; sessions: number };
    }>("x.programs.progress", {}, as(ana));
    expect(p.tally).toMatchObject({ thisWeek: 2, sessions: 2 });
    expect(p.exercises.find((e) => e.name === `${WORD} carry`)?.best.metres).toBe(25);
    const h = await run<{ sets: unknown[] }>(
      "x.programs.history",
      { exerciseId: bank.row },
      as(ana),
    );
    expect(h.sets).toHaveLength(2);
  });

  it("keeps it to do again, and sets one up for later", async () => {
    const kept = {
      key: "keep_lower_0001",
      name: "Lower body",
      exercises: [{ exerciseId: bank.row, sets: [{ reps: 8, load: 45 }, {}] }],
    };
    await run("x.programs.workoutSave", { ...kept, changedAt: tick() }, as(ana));
    await run("x.programs.workoutSave", { ...kept, changedAt: 3, name: "Late" }, as(ana));
    await save(ana, {
      key: "wk_later_0001",
      state: "planned",
      name: "Upper body",
      date: "2099-01-05",
      workoutKey: kept.key,
      exercises: kept.exercises,
    });
    const t = await training(ana);
    expect(t.workouts).toMatchObject([
      { key: kept.key, name: "Lower body", exercises: [{ sets: [{ reps: 8, load: 45 }, {}] }] },
    ]);
    expect(t.open).toMatchObject([{ name: "Upper body", state: "planned" }]);
    // Not one a coach set: their program's day is as it was.
    const day = await run<{ sessions: unknown[] }>(
      "x.programs.today",
      { date: "2099-01-05" },
      as(ana),
    );
    expect(day.sessions).toEqual([]);
  });

  it("picks their own number of workouts a week", async () => {
    const goal = await run<Training["goal"]>("x.programs.goalSet", { perWeek: 2 }, as(ana));
    expect(goal).toEqual({ perWeek: 2, thisWeek: 2, weeksInARow: 1 });
    await run("x.programs.goalSet", { perWeek: 5 }, as(ana));
    expect((await training(ana)).goal).toMatchObject({ perWeek: 5, weeksInARow: 0 });
    expect((await training(bea)).goal.perWeek).toBe(3);
  });

  it("nothing ticked is not finished, and the sentence says what to do", async () => {
    const refused = await refusal(
      save(ana, {
        key: "wk_empty_0001",
        state: "done",
        name: "Empty",
        date: today,
        exercises: [{ exerciseId: bank.row, sets: [{ reps: 5 }] }],
      }),
    );
    expect(refused.message).toContain("Tick a set");
  });
});

describe("who reads it", () => {
  const texts = async (who: ActingUser) => {
    const out: string[] = [];
    for (const object of [SESSION, LOG, EXERCISE, "programs.workout", "programs.goal"]) {
      const page = await run<Page>("record.list", { object, limit: 200 }, staff(who)).catch(
        () => ({ items: [] }) as Page,
      );
      out.push(JSON.stringify(page.items));
    }
    return out.join("\n");
  };

  it("not another member, by any tool or address", async () => {
    const mine = (await training(ana)).done[0];
    expect(await training(bea)).toMatchObject({ workouts: [], open: [], done: [] });
    for (const call of [
      () => run("my.get", { object: SESSION, id: mine?.id }, as(bea)),
      () => run("x.programs.sessionGet", { sessionId: mine?.id }, as(bea)),
      () => run("x.programs.sessionComplete", { sessionId: mine?.id, state: "planned" }, as(bea)),
      () =>
        run(
          "x.programs.logAdd",
          { sessionId: mine?.id, item: "A1", setNumber: 1, actual: { reps: 1 } },
          as(bea),
        ),
    ]) {
      expect((await refusal(call())).code).toMatch(/not_found|extension_error/);
    }
    // Their own key, the same as hers: hers is untouched.
    expect(await run("x.programs.ownDelete", { key: mine?.key }, as(bea))).toEqual({
      deleted: false,
    });
    expect((await training(ana)).done).toHaveLength(2);
  });

  it("no staff: not an admin, the desk, nor a coach who isn't theirs", async () => {
    for (const who of [admin, other, trainer, coach]) {
      const all = await texts(who);
      expect(all).not.toContain(WORD);
      expect(all).not.toContain("Tuesday workout");
      expect(all).not.toContain("Lower body");
    }
    const id = (await training(ana)).done[0]?.id;
    for (const who of [admin, other]) {
      for (const call of [
        () => run("record.get", { object: SESSION, id }, staff(who)),
        () => run("x.programs.sessionGet", { sessionId: id }, staff(who)),
      ]) {
        expect((await refusal(call())).code).toMatch(/not_found|extension_error/);
      }
      const p = await run<{ exercises: unknown[]; tally: { sessions: number } }>(
        "x.programs.progress",
        { personId: ana.personId },
        staff(who),
      );
      expect(p).toMatchObject({ exercises: [], tally: { sessions: 0 } });
    }
  });

  it("the coach they are with now, beside the week's sessions, until the coaching ends", async () => {
    const program = await create(admin, PROGRAM, {
      title: "Coached",
      kind: "client",
      layout: twoWeeks(bank),
    });
    await run("record.publish", { object: PROGRAM, id: program }, staff(admin));
    assignment = (
      await run<{ assignmentId: string }>(
        "x.programs.assign",
        { programId: program, personId: ana.personId, startDate: "2026-12-07" },
        staff(admin),
      )
    ).assignmentId;
    const setCoach = (values: Record<string, unknown>) =>
      run("record.update", { object: ASSIGNMENT, id: assignment, values }, staff(admin));
    for (const who of [coach, trainer]) {
      await setCoach({ coach: who.id });
      const sessions = await listed(SESSION, who);
      expect(sessions.map((s) => s.values.name)).toContain("Tuesday workout");
      expect(sessions.map((s) => s.values.name)).toContain("Press 1");
      const own = sessions.find((s) => s.values.name === "Tuesday workout");
      const detail = await run<{ logged: unknown[]; exercises: { name: string }[] }>(
        "x.programs.sessionGet",
        { sessionId: own?.id, personId: ana.personId },
        staff(who),
      );
      expect(detail.logged).toHaveLength(3);
      expect(detail.exercises.map((e) => e.name)).toContain(`${WORD} carry`);
      // To the coach themselves, not to an assistant or MCP client working for them.
      for (const actor of ["assistant", "mcp"] as const) {
        const working = staff(who, { actor });
        const read = await run<Page>("record.list", { object: SESSION, limit: 200 }, working);
        const names = read.items.map((s) => s.values.name);
        expect(names).toContain("Press 1");
        expect(names).not.toContain("Tuesday workout");
        const asked = refusal(
          run("x.programs.sessionGet", { sessionId: own?.id, personId: ana.personId }, working),
        );
        expect((await asked).code).toMatch(/not_found|extension_error/);
      }
      // Read, never changed; and what she keeps to do again is hers alone.
      expect(
        (
          await refusal(
            run(
              "record.update",
              { object: SESSION, id: own?.id, values: { name: "x" } },
              staff(who),
            ),
          )
        ).code,
      ).toBe("forbidden");
      expect(await texts(who)).not.toContain("Lower body");
      expect(await texts(admin)).not.toContain("Tuesday workout");
    }
    expect(await texts(coach)).not.toContain(WORD);
    await setCoach({ state: "ended" });
    expect(await texts(trainer)).not.toContain("Tuesday workout");
  });

  it("never in the gym's bank: a program is built and counted without it", async () => {
    const outcome = await run<{ items?: unknown }>(
      "x.programs.exercisesUpsert",
      { exercises: [{ name: `${WORD} carry`, type: "strength", measure: "time" }] },
      staff(admin),
    );
    // The gym adds one of the same name: its own, beside hers.
    expect(JSON.stringify(outcome)).toContain("made");
    const own = await rawSql.all(
      "SELECT id FROM x_programs_exercise WHERE name = ? AND source = 'own'",
      `${WORD} carry`,
    );
    expect(own).toHaveLength(1);
  });
});

describe("beside a program", () => {
  it("finishing one on a program's day leaves both", async () => {
    const day = "2026-12-07";
    await save(ana, {
      key: "wk_same_day_01",
      state: "done",
      name: "Lunch run",
      date: day,
      exercises: [{ exerciseId: bank.pike, sets: [{ reps: 5, done: true }] }],
    });
    const page = await run<Page>(
      "my.list",
      { object: SESSION, filter: { field: "date", op: "eq", value: day } },
      as(ana),
    );
    expect(page.items.map((s) => s.values.name).sort()).toEqual(["Lunch run", "Press 1"]);
    // A session of a program is never one to delete here.
    const theirs = page.items.find((s) => s.values.name === "Press 1");
    expect(await run("x.programs.ownDelete", { key: theirs?.id }, as(ana))).toEqual({
      deleted: false,
    });
    expect(await run("x.programs.ownDelete", { key: "wk_same_day_01" }, as(ana))).toEqual({
      deleted: true,
    });
  });
});

describe("the gym's settings", () => {
  it("turned off: no new one, and what they have goes on", async () => {
    const day = (await training(bea)).today;
    const exercises = [{ exerciseId: bank.row, sets: [{ reps: 5, load: 20, done: true }] }];
    await save(bea, { key: "wk_bea_00001", name: "Rows", date: day, exercises });
    await settings({ ownWorkouts: false, weeklyGoal: 4 });
    const t = await training(bea);
    expect(t).toMatchObject({ allowed: false, goal: { perWeek: 4 } });
    const refused = await refusal(
      save(bea, { key: "wk_bea_00002", name: "More", date: day, exercises }),
    );
    expect(refused.message).toContain("turned off");
    await save(bea, { key: "wk_bea_00001", state: "done", name: "Rows", date: day, exercises });
    expect((await training(bea)).done).toHaveLength(1);
    await settings({ ownWorkouts: true, ownExercises: false });
    const own = await refusal(
      save(bea, {
        key: "wk_bea_00003",
        name: "Odd",
        date: day,
        exercises: [
          { own: { key: "ex_bea_00001", name: "Sled drag", measure: "distance" }, sets: [{}] },
        ],
      }),
    );
    expect(own.message).toContain("Take out the one you added");
    // The name they typed is in no audit row: not the refusal's words, its details or the input.
    const kept = await rawSql.all<{ id: string; row: string }>(
      "SELECT id, CAST(to_jsonb(a) AS text) AS row FROM core_audit a WHERE CAST(error AS text) LIKE '%own_exercises_off%'",
    );
    expect(kept.length).toBeGreaterThan(0);
    const named = await rawSql.all(
      "SELECT id FROM core_audit a WHERE CAST(to_jsonb(a) AS text) LIKE '%Sled drag%'",
    );
    expect(named).toEqual([]);
    await settings({ ownExercises: null, weeklyGoal: null });
  });
});

describe("merging two members", () => {
  it("who each set a goal: the one kept has theirs still, and both people's workouts", async () => {
    const [cal, dot] = [
      await createCustomer(admin, "cal", "Cal"),
      await createCustomer(admin, "dot", "Dot"),
    ];
    const date = (await training(cal)).today;
    const exercises = [{ exerciseId: bank.row, sets: [{ reps: 5, load: 20, done: true }] }];
    for (const [who, perWeek] of [
      [cal, 2],
      [dot, 4],
    ] as const) {
      await run("x.programs.goalSet", { perWeek }, as(who));
      await save(who, {
        key: `wk_merge_000${perWeek}`,
        state: "done",
        name: "Rows",
        date,
        exercises,
      });
    }
    // One of the two accounts is turned off first, as the merge asks.
    await run("customer.disable", { id: dot.customerId }, staff(admin));
    await run("person.merge", { survivorId: cal.personId, mergedId: dot.personId }, staff(admin));
    const after = await training(cal);
    expect(after.goal.perWeek).toBe(2);
    expect(after.done).toHaveLength(2);
    await run("x.programs.goalSet", { perWeek: 5 }, as(cal));
    expect((await training(cal)).goal.perWeek).toBe(5);
    await run("person.erase", { id: cal.personId, confirm: true }, staff(admin));
  });
});

describe("erasing the member", () => {
  it("removes their workouts, sets and own exercises, and nobody else's", async () => {
    await run("person.erase", { id: ana.personId, confirm: true }, staff(admin));
    for (const table of ["session", "log", "exercise"]) {
      const rows = await rawSql.all<{ n: number }>(
        `SELECT count(*) AS n FROM x_programs_${table} WHERE source = 'own' AND ${table === "exercise" ? "owner" : "person"} = ?`,
        ana.personId,
      );
      expect(Number(rows[0]?.n), table).toBe(0);
    }
    for (const table of ["workout", "goal"]) {
      const rows = await rawSql.all(`SELECT id FROM x_programs_${table}`);
      expect(rows, table).toHaveLength(0);
    }
    expect((await training(bea)).done).toHaveLength(1);
  });
});
