// Stage 93 step 19 in the real host (decisions 32 to 39): an online program, done by each person
// from the day they join. Its sessions are numbered and done in order on any day; a member picks
// their own starting level where the program says so, once; the builder's counts read its people;
// programs are reused by a linked copy and from the library. Joining from a course sale or access
// is Courses' (apps/runner/test/courses.test.ts) and the membership source is the host's
// (packages/core/test/subscription-access-chosen.test.ts).
import type { ActingUser, CustomerPrincipal } from "@composable-os/core";
import { beforeAll, describe, expect, it } from "vitest";
import type { Layout } from "../../../packs/programs/layout.ts";
import { createAdmin } from "./helpers.ts";
import {
  as,
  CLASSTYPE,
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
let online: string;
let rungs: string[];

const TODAY = new Date().toISOString().slice(0, 10);

function layout(sessions: number): Layout {
  return {
    weeks: [
      {
        sessions: Array.from({ length: sessions }, (_, i) => ({
          name: `Lever ${i + 1}`,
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
                  levels: [{ level: 1, sets: [{ kind: "time", seconds: 20 }] }],
                },
              ],
            },
          ],
        })),
      },
    ],
  } as unknown as Layout;
}

interface Today {
  sessions: { id: string; number?: number | null; name: string; state: string | null }[];
}

beforeAll(async () => {
  admin = await createAdmin();
  await installPrograms(admin);
  rungs = [];
  for (const name of ["Tuck lever", "Advanced tuck lever", "Full lever"]) {
    rungs.push(await create(admin, EXERCISE, { name, measure: "hold", video: "https://v/x" }));
  }
  lever = (
    await run<{ progressionId: string }>(
      "x.programs.progressionWrite",
      { name: "Front lever", levels: rungs.map((exercise) => ({ exercise, moveOn: "3 x 10 s" })) },
      staff(admin),
    )
  ).progressionId;
  online = await create(admin, PROGRAM, {
    title: "Front lever at home",
    kind: "course",
    sessionsPerWeek: 3,
    where: "home",
    startLevel: "pick",
    layout: layout(4),
  });
  await run("record.publish", { object: PROGRAM, id: online }, staff(admin));
  a = await createCustomer(admin, "online-a");
  b = await createCustomer(admin, "online-b");
  // Joining (as Courses' automation does on a holder's first open): from that day.
  for (const who of [a, b]) {
    await run(
      "x.programs.assign",
      { programId: online, personId: who.personId, startDate: TODAY },
      staff(admin),
    );
  }
}, 120_000);

describe("an online program", () => {
  it("is a person's, from the day they join, never a class type's", async () => {
    const classType = await create(admin, CLASSTYPE, { name: "Online class", order: 1 });
    expect(
      await refusal(
        run(
          "x.programs.assign",
          { programId: online, classTypeId: classType, startDate: TODAY },
          staff(admin),
        ),
      ),
    ).toMatchObject({ inner: "invalid_input" });
  });

  it("numbers its sessions, and today is the next one not done, whatever its suggested day", async () => {
    const first = await run<Today>("x.programs.today", { date: TODAY }, as(a));
    expect(first.sessions.map((s) => [s.number, s.name])).toEqual([[1, "Lever 1"]]);
    // Another day, still session 1: it is done in order on any day.
    const later = new Date(Date.now() + 5 * 86_400_000).toISOString().slice(0, 10);
    expect(
      (await run<Today>("x.programs.today", { date: later }, as(a))).sessions.map((s) => s.number),
    ).toEqual([1]);
    await run(
      "x.programs.sessionComplete",
      { sessionId: first.sessions[0]?.id, state: "done" },
      as(a),
    );
    // Done today: today shows it, and the next.
    const after = await run<Today>("x.programs.today", { date: TODAY }, as(a));
    expect(after.sessions.map((s) => [s.number, s.state])).toEqual([
      [1, "done"],
      [2, "planned"],
    ]);
    // Suggested days spread three a week from the start.
    const sessions = await run<{ items: { values: Record<string, unknown> }[] }>(
      "record.list",
      {
        object: "programs.session",
        filter: { field: "person", op: "eq", value: b.personId },
        sort: { field: "number", direction: "asc" },
      },
      staff(admin),
    );
    const day = (n: number) =>
      new Date(Date.parse(TODAY) + n * 86_400_000).toISOString().slice(0, 10);
    expect(sessions.items.map((s) => [s.values.number, s.values.date])).toEqual([
      [1, day(0)],
      [2, day(2)],
      [3, day(4)],
      [4, day(7)],
    ]);
  });

  it("lets a member pick their own starting level once; afterwards it moves a level at a time", async () => {
    const picked = await run<{ level: number; exerciseId: string }>(
      "x.programs.levelPick",
      { progressionId: lever, level: 2 },
      as(a),
    );
    expect(picked).toMatchObject({ level: 2, exerciseId: rungs[1] });
    expect(
      await refusal(run("x.programs.levelPick", { progressionId: lever, level: 3 }, as(a))),
    ).toMatchObject({ inner: "invalid_input" });
    // Their session is their level's.
    const today = await run<{
      sessions: { plan: { blocks: { items: { exercises: { exercise: string }[] }[] }[] } }[];
    }>("x.programs.today", { date: TODAY }, as(a));
    expect(today.sessions.at(-1)?.plan.blocks[0]?.items[0]?.exercises[0]?.exercise).toBe(rungs[1]);
  });

  it("refuses a pick where the program does not have each person pick", async () => {
    const coached = await create(admin, PROGRAM, {
      title: "Everyone at level 1",
      kind: "course",
      startLevel: "first",
      layout: layout(1),
    });
    await run("record.publish", { object: PROGRAM, id: coached }, staff(admin));
    const c = await createCustomer(admin, "online-c");
    await run(
      "x.programs.assign",
      { programId: coached, personId: c.personId, startDate: TODAY },
      staff(admin),
    );
    expect(
      await refusal(run("x.programs.levelPick", { progressionId: lever, level: 2 }, as(c))),
    ).toMatchObject({ inner: "forbidden" });
  });

  it("refuses a test on day 1 until assessments are built", async () => {
    const saved = await run<{ outcome: string; problems: { path: string }[] }>(
      "x.programs.programSave",
      {
        program: {
          title: "Tested",
          kind: "online",
          startLevel: "test",
          weeks: [
            {
              sessions: [
                {
                  name: "One",
                  day: 1,
                  blocks: [
                    {
                      label: "A",
                      items: [
                        {
                          label: "A1",
                          exercises: [
                            { exercise: "Tuck lever", sets: [{ kind: "hold", seconds: 10 }] },
                          ],
                        },
                      ],
                    },
                  ],
                },
              ],
            },
          ],
        },
        dryRun: true,
      },
      staff(admin),
    );
    expect(saved.problems.map((p) => p.path)).toContain("startLevel");
  });

  it("counts its members at each level for the builder", async () => {
    const counts = await run<{
      kind: string;
      counts: { level: number; people: number }[];
      notSet: number;
    }>("x.programs.levelCounts", { programId: online, progressionId: lever }, staff(admin));
    expect(counts.kind).toBe("online");
    expect(counts.counts).toEqual([
      { level: 1, people: 0 },
      { level: 2, people: 1 },
      { level: 3, people: 0 },
    ]);
    expect(counts.notSet).toBe(1);
  });
});

describe("reusing programs", () => {
  it("copies a program with a link to it, and gives a library program to two people unchanged", async () => {
    const copy = await run<{ programId: string; copiedFrom: string }>(
      "x.programs.programCopy",
      { programId: online, title: "Front lever, gym", library: true },
      staff(admin),
    );
    expect(copy.copiedFrom).toBe(online);
    const made = await run<{ values: Record<string, unknown> }>(
      "record.get",
      { object: PROGRAM, id: copy.programId },
      staff(admin),
    );
    expect(made.values).toMatchObject({
      title: "Front lever, gym",
      kind: "course",
      copiedFrom: online,
      library: true,
      sessionsPerWeek: 3,
    });
    const assignments = await run<{ items: { values: Record<string, unknown> }[] }>(
      "record.list",
      { object: "programs.assignment", filter: { field: "program", op: "eq", value: online } },
      staff(admin),
    );
    expect(assignments.items.map((x) => x.values.programVersion)).toEqual([1, 1]);
  });
});
