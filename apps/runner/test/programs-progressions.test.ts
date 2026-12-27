// Stage 93 step 2 in the real host (ADR 1270, amended): a progression's levels, each person's level
// on it, and a program item that names it. Two members on one class session each read their own
// level; a member moves only their own, up one, or down one to undo their own move up; a coach
// sets any level; every change leaves a move; a member reads no one else's; a logged set records
// the progression and the level; the builder's counts read where a program's people are.
import type { ActingUser, CustomerPrincipal } from "@composable-os/core";
import { beforeAll, describe, expect, it } from "vitest";
import type { Layout } from "../../../packs/programs/layout.ts";
import { createAdmin } from "./helpers.ts";
import {
  as,
  CLASSTYPE,
  classFromBefore,
  create,
  createCustomer,
  EXERCISE,
  installPrograms,
  PROGRAM,
  refusal,
  run,
  staff,
} from "./programs-fixture.ts";

let admin: ActingUser;
let a: CustomerPrincipal;
let b: CustomerPrincipal;
let lever: string;
let rungs: string[];
let program: string;
let classType: string;
let classSession: string;

interface Position {
  progressionId: string;
  level: number;
  levels: number;
  exerciseId: string | null;
}
interface Item {
  kind: string;
  label: string;
  exercises?: { exercise: string; sets: { reps?: number; seconds?: number }[] }[];
  levels?: { level: number; exercise: { exercise: string } }[];
  progression?: { id: string; level: number; levelSet: boolean };
}
interface Read {
  sessions: { id: string; plan: { blocks: { items: Item[] }[] } }[];
}

const itemOf = (read: Read) => read.sessions[0]?.plan.blocks[0]?.items[0] as Item;

function layout(): Layout {
  return {
    weeks: [
      {
        sessions: [
          {
            name: "Lever day",
            day: 1,
            blocks: [
              {
                label: "A",
                items: [
                  {
                    kind: "progression",
                    label: "A1",
                    progression: lever,
                    from: 1,
                    to: 3,
                    levels: [
                      { level: 1, sets: [{ kind: "time", seconds: 20 }] },
                      { level: 3, sets: [{ kind: "time", seconds: 10 }] },
                    ],
                  },
                ],
              },
            ],
          },
        ],
      },
    ],
  } as unknown as Layout;
}

beforeAll(async () => {
  admin = await createAdmin();
  await installPrograms(admin);
  rungs = [];
  for (const name of ["Tuck lever", "Advanced tuck lever", "Straddle lever", "Full lever"]) {
    rungs.push(await create(admin, EXERCISE, { name, measure: "hold" }));
  }
  const made = await run<{ progressionId: string; outcome: string }>(
    "x.programs.progressionWrite",
    {
      name: "Front lever",
      levels: [
        { exercise: "tuck LEVER", moveOn: "3 x 10 s" },
        { exercise: "Advanced tuck lever" },
        { exercise: "Straddle lever" },
        { exercise: rungs[3] },
      ],
    },
    staff(admin),
  );
  expect(made.outcome).toBe("made");
  lever = made.progressionId;
  classType = await create(admin, CLASSTYPE, { name: "Levers", order: 1 });
  // Dated by weekday: published before the host refused one in a class program (ADR 1340).
  program = await classFromBefore(admin, { title: "Levers", layout: layout() });
  await run(
    "x.programs.assign",
    { programId: program, classTypeId: classType, startDate: "2027-08-02" },
    staff(admin),
  );
  a = await createCustomer(admin, "lever-a");
  b = await createCustomer(admin, "lever-b");
}, 120_000);

describe("a progression", () => {
  it("is written again unchanged, and refuses an exercise the bank does not have", async () => {
    const again = await run<{ outcome: string }>(
      "x.programs.progressionWrite",
      {
        name: "front lever",
        levels: [
          { exercise: rungs[0], moveOn: "3 x 10 s" },
          { exercise: rungs[1] },
          { exercise: rungs[2] },
          { exercise: rungs[3] },
        ],
      },
      staff(admin),
    );
    // Matched by its name; the name as given is kept, so only that changed.
    expect(again.outcome).toBe("changed");
    const missing = await refusal(
      run(
        "x.programs.progressionWrite",
        { name: "Planche", levels: [{ exercise: "Tuck planche" }, { exercise: rungs[0] }] },
        staff(admin),
      ),
    );
    expect(JSON.stringify(missing)).toContain("Tuck planche");
  });
});

describe("each person's level", () => {
  it("is the coach's to set first; a member with none set is told so", async () => {
    const none = await refusal(
      run("x.programs.levelMove", { progressionId: lever, direction: "up" }, as(a)),
    );
    expect(none.inner).toBe("invalid_input");
    expect(none.message).toContain("Your coach sets your starting level");
    const set = await run<Position>(
      "x.programs.levelSet",
      { personId: a.personId, progressionId: lever, level: 3 },
      staff(admin),
    );
    expect(set).toMatchObject({ level: 3, levels: 4, exerciseId: rungs[2] });
    await run(
      "x.programs.levelSet",
      { personId: b.personId, progressionId: lever, level: 1 },
      staff(admin),
    );
  });

  it("gives two members on one class session each their own level", async () => {
    const readA = await run<Read>(
      "x.programs.classToday",
      { classTypeId: classType, date: "2027-08-02" },
      as(a),
    );
    classSession = readA.sessions[0]?.id as string;
    expect(itemOf(readA)).toMatchObject({
      kind: "all",
      exercises: [{ exercise: rungs[2], sets: [{ seconds: 10 }] }],
      progression: { id: lever, level: 3, levelSet: true },
    });
    const readB = await run<unknown>("x.programs.sessionGet", { sessionId: classSession }, as(b));
    const sessionB = (readB as unknown as { session: Read["sessions"][number] }).session;
    expect(sessionB.plan.blocks[0]?.items[0]).toMatchObject({
      exercises: [{ exercise: rungs[0], sets: [{ seconds: 20 }] }],
      progression: { level: 1 },
    });
    // A coach reading the class for no one sees every level it covers.
    const coach = await run<Read>(
      "x.programs.classToday",
      { classTypeId: classType, date: "2027-08-02" },
      staff(admin),
    );
    expect(itemOf(coach).kind).toBe("levels");
    expect(itemOf(coach).levels?.map((l) => [l.level, l.exercise.exercise])).toEqual([
      [1, rungs[0]],
      [2, rungs[1]],
      [3, rungs[2]],
    ]);
  });

  it("lets a member move only their own, up one, or down one to undo their own move up", async () => {
    const up = await run<Position>(
      "x.programs.levelMove",
      { progressionId: lever, direction: "up" },
      as(b),
    );
    expect(up.level).toBe(2);
    const down = await run<Position>(
      "x.programs.levelMove",
      { progressionId: lever, direction: "down" },
      as(b),
    );
    expect(down.level).toBe(1);
    // At the first level there is no level below.
    expect(
      await refusal(
        run("x.programs.levelMove", { progressionId: lever, direction: "down" }, as(b)),
      ),
    ).toMatchObject({ inner: "invalid_input" });
    // Set by a coach, a level is not the member's to take back down.
    expect(
      await refusal(
        run("x.programs.levelMove", { progressionId: lever, direction: "down" }, as(a)),
      ),
    ).toMatchObject({ inner: "forbidden" });
    // A member never names another person.
    expect(
      await refusal(
        run(
          "x.programs.levelMove",
          { progressionId: lever, direction: "up", personId: a.personId },
          as(b),
        ),
      ),
    ).toBeTruthy();
    // A coach moves anyone's, down as well.
    const coachDown = await run<Position>(
      "x.programs.levelMove",
      { progressionId: lever, direction: "down", personId: a.personId },
      staff(admin),
    );
    expect(coachDown.level).toBe(2);
  });

  it("leaves a move for every change, and a member reads only their own", async () => {
    type Levels = {
      positions: (Position & { moves: { from: number | null; to: number; byRole: string }[] })[];
    };
    const mine = await run<Levels>("x.programs.levels", {}, as(b));
    expect(mine.positions).toHaveLength(1);
    expect(mine.positions[0]?.moves.map((m) => [m.from, m.to, m.byRole])).toEqual([
      [2, 1, "member"],
      [1, 2, "member"],
      [null, 1, "coach"],
    ]);
    const forA = await run<Levels>("x.programs.levels", { personId: a.personId }, staff(admin));
    expect(forA.positions[0]?.moves.map((m) => [m.from, m.to])).toEqual([
      [3, 2],
      [null, 3],
    ]);
    // The seam holds a member to their own: another's position is not there to read.
    const all = await run<{ items: { id: string; values: Record<string, unknown> }[] }>(
      "my.list",
      { object: "programs.position" },
      as(b),
    );
    expect(all.items).toHaveLength(1);
    expect(all.items[0]?.values.level).toBe(1);
    // And not theirs to write directly.
    expect(
      await refusal(
        run(
          "my.update",
          { object: "programs.position", id: all.items[0]?.id, values: { level: 4 } },
          as(b),
        ),
      ),
    ).toBeTruthy();
  });

  it("records the progression and the level on a logged set", async () => {
    const own = await run<Record<string, unknown>>(
      "x.programs.logAdd",
      { sessionId: classSession, item: "A1", setNumber: 1, actual: { seconds: 12 } },
      as(a),
    );
    expect(own).toMatchObject({
      exercise: rungs[1],
      progression: lever,
      progressionLevel: 2,
      target: { seconds: 20 },
    });
    // A level said is the level done, when not the person's own.
    const said = await run<Record<string, unknown>>(
      "x.programs.logAdd",
      {
        sessionId: classSession,
        item: "A1",
        setNumber: 1,
        progressionLevel: 1,
        actual: { seconds: 20 },
      },
      as(b),
    );
    expect(said).toMatchObject({ exercise: rungs[0], progression: lever, progressionLevel: 1 });
  });

  it("counts a class program's people at each level, for the builder", async () => {
    const counts = await run<{
      kind: string;
      counts: { level: number; people: number }[];
      notSet: number;
    }>("x.programs.levelCounts", { programId: program, progressionId: lever }, staff(admin));
    expect(counts.kind).toBe("class");
    expect(counts.counts.slice(0, 2)).toEqual([
      { level: 1, people: 1 },
      { level: 2, people: 1 },
    ]);
    expect(counts.notSet).toBe(0);
    // Staff only.
    expect(
      await refusal(
        run("x.programs.levelCounts", { programId: program, progressionId: lever }, as(a)),
      ),
    ).toBeTruthy();
  });

  it("gives a person's program each person's level and when they reached it", async () => {
    const own = await create(admin, PROGRAM, {
      title: "A's levers",
      kind: "client",
      layout: layout(),
    });
    await run("record.publish", { object: PROGRAM, id: own }, staff(admin));
    await run(
      "x.programs.assign",
      { programId: own, personId: a.personId, startDate: "2027-08-02" },
      staff(admin),
    );
    const counts = await run<{
      kind: string;
      people: { personId: string; level: number | null; since: string | null }[];
    }>("x.programs.levelCounts", { programId: own, progressionId: lever }, staff(admin));
    expect(counts.kind).toBe("personal");
    expect(counts.people).toEqual([
      expect.objectContaining({ personId: a.personId, level: 2, since: expect.any(String) }),
    ]);
    // A draft written for a person, not yet assigned, answers that person too: the builder
    // marks their level before the program is published (ADR 0448, amended 2026-12-12).
    const draft = await create(admin, PROGRAM, {
      title: "A's next levers",
      kind: "client",
      person: a.personId,
      layout: layout(),
    });
    const drafted = await run<{ people: { personId: string; level: number | null }[] }>(
      "x.programs.levelCounts",
      { programId: draft, progressionId: lever },
      staff(admin),
    );
    expect(drafted.people).toEqual([expect.objectContaining({ personId: a.personId, level: 2 })]);
    // On the person's own session, today reads their level.
    const today = await run<Read>("x.programs.today", { date: "2027-08-02" }, as(a));
    expect(itemOf(today).progression).toMatchObject({ level: 2 });
  });
});

describe("a level with more than one exercise", () => {
  let row: string;
  let bar: string[];
  let session: string;
  const LEVELS = [
    { exercises: ["Ring row", "Band row"], mode: "alternatives" },
    { exercise: "Chin-up", moveOn: "5 in a row" },
    { exercises: ["Pull-up", "Hollow hold"] },
  ];
  const write = (levels: unknown, name = "Pull-up line") =>
    run<{ progressionId: string; outcome: string }>(
      "x.programs.progressionWrite",
      { name, levels },
      staff(admin),
    );

  beforeAll(async () => {
    bar = [];
    for (const name of ["Ring row", "Band row", "Chin-up", "Pull-up", "Hollow hold"])
      bar.push(await create(admin, EXERCISE, { name, measure: "reps" }));
    const made = await write(LEVELS);
    expect(made.outcome).toBe("made");
    row = made.progressionId;
    const type = await create(admin, CLASSTYPE, { name: "Pulling", order: 2 });
    const levels = [
      {
        level: 1,
        sets: [{ kind: "reps", reps: 8 }],
        exercises: [{ exercise: bar[1], sets: [{ kind: "reps", reps: 12 }] }],
      },
    ];
    const plan = layout();
    const item = plan.weeks[0]?.sessions[0]?.blocks[0]?.items[0] as unknown as Record<
      string,
      unknown
    >;
    Object.assign(item, { progression: row, levels });
    const pulling = await classFromBefore(admin, { title: "Pulling", layout: plan });
    await run(
      "x.programs.assign",
      { programId: pulling, classTypeId: type, startDate: "2027-08-02" },
      staff(admin),
    );
    for (const [who, level] of [
      [a, 1],
      [b, 3],
    ] as const)
      await run(
        "x.programs.levelSet",
        { personId: who.personId, progressionId: row, level },
        staff(admin),
      );
    const read = await run<Read>(
      "x.programs.classToday",
      { classTypeId: type, date: "2027-08-02" },
      as(a),
    );
    session = read.sessions[0]?.id as string;
    // Either of the two, each with its own sets: one step, whichever they do.
    expect(itemOf(read)).toMatchObject({
      kind: "all",
      exercises: [
        { exercise: bar[0], sets: [{ reps: 8 }] },
        { exercise: bar[1], sets: [{ reps: 12 }] },
      ],
      progression: { id: row, level: 1, levelSet: true, mode: "alternatives" },
    });
  });

  it("is written again unchanged, and refuses what a level can't be", async () => {
    expect((await write(LEVELS)).outcome).toBe("unchanged");
    const refused = async (level: unknown) =>
      (await refusal(write([level, { exercise: "Chin-up" }], "Never made"))) as unknown;
    expect(await refused({ exercises: ["Ring row", "ring row"] })).toBeTruthy();
    expect(await refused({ exercise: "Ring row", exercises: ["Band row"] })).toBeTruthy();
    expect(await refused({ moveOn: "No exercise" })).toBeTruthy();
    expect(JSON.stringify(await refused({ exercises: ["Ring row", "Not here"] }))).toContain(
      "Not here",
    );
  });

  it("shows a class every exercise of every level", async () => {
    const read = await run<{ session: Read["sessions"][number] }>(
      "x.programs.sessionGet",
      { sessionId: session },
      staff(admin),
    );
    expect(read.session.plan.blocks[0]?.items[0]).toMatchObject({
      kind: "levels",
      levels: [
        { level: 1, mode: "alternatives", exercises: [{ exercise: bar[0] }, { exercise: bar[1] }] },
        { level: 2, mode: "one", exercise: { exercise: bar[2] } },
        { level: 3, mode: "together", exercises: [{ exercise: bar[3] }, { exercise: bar[4] }] },
      ],
    });
  });

  it("logs the exercise done, and leaves the level and its moves as they were", async () => {
    const before = await run("x.programs.levels", {}, as(a));
    const logged = await run<Record<string, unknown>>(
      "x.programs.logAdd",
      { sessionId: session, item: "A1", exerciseId: bar[1], setNumber: 1, actual: { reps: 12 } },
      as(a),
    );
    expect(logged).toMatchObject({
      exercise: bar[1],
      progression: row,
      progressionLevel: 1,
      target: { reps: 12 },
    });
    expect(await run("x.programs.levels", {}, as(a))).toEqual(before);
    const up = await run<Position>(
      "x.programs.levelMove",
      { progressionId: row, direction: "up" },
      as(a),
    );
    expect(up).toMatchObject({ level: 2, levels: 3, exerciseId: bar[2] });
  });

  it("counts for the bank every exercise a program's levels hold", async () => {
    const { usage } = await run<{ usage: { exerciseId: string; programs: number }[] }>(
      "x.programs.bankUsage",
      { exerciseIds: bar },
      staff(admin),
    );
    expect(usage.map((u) => u.programs)).toEqual([1, 1, 1, 1, 1]);
  });

  it("logs a level typed into a class above the fifth, as a copy of a long progression has", async () => {
    const type = await create(admin, CLASSTYPE, { name: "Long ladder", order: 3 });
    const plan = layout();
    const block = plan.weeks[0]?.sessions[0]?.blocks[0] as unknown as { items: unknown[] };
    block.items = [
      {
        kind: "levels",
        label: "A1",
        levels: Array.from({ length: 12 }, (_, i) => ({
          mode: "one",
          level: i + 1,
          exercise: { exercise: bar[i % bar.length], sets: [{ kind: "reps", reps: i + 1 }] },
        })),
      },
    ];
    const long = await classFromBefore(admin, { title: "Long ladder", layout: plan });
    await run(
      "x.programs.assign",
      { programId: long, classTypeId: type, startDate: "2027-08-02" },
      staff(admin),
    );
    const read = await run<Read>(
      "x.programs.classToday",
      { classTypeId: type, date: "2027-08-02" },
      as(a),
    );
    const logged = await run<Record<string, unknown>>(
      "x.programs.logAdd",
      {
        sessionId: read.sessions[0]?.id,
        item: "A1",
        level: 12,
        setNumber: 1,
        actual: { reps: 12 },
      },
      as(a),
    );
    expect(logged).toMatchObject({ level: 12, target: { reps: 12 } });
  });
});
