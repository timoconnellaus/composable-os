// Stage 101 in the real host (ADR 1360): when a person starts an online program. Their first day,
// one date for everyone (a late joiner begins at the week everyone is on), or so long before or
// after a date of theirs; someone whose date is not known waits, and starts once it is kept.
import type { ActingUser, CustomerPrincipal } from "@composable-os/core";
import { beforeAll, describe, expect, it } from "vitest";
import type { Layout } from "../../../packs/programs/layout.ts";
import { addDays } from "../../../packs/programs/timetable.ts";
import { createAdmin } from "./helpers.ts";
import {
  ASSIGNMENT,
  as,
  create,
  createCustomer,
  EXERCISE,
  installPrograms,
  refusal,
  PROGRAM,
  run,
  SESSION,
  staff,
} from "./programs-fixture.ts";

let admin: ActingUser;
let row: string;
const TODAY = new Date().toISOString().slice(0, 10);

/** Four weeks, two sessions a week. */
function layout(): Layout {
  return {
    weeks: Array.from({ length: 4 }, (_, w) => ({
      sessions: [1, 2].map((n) => ({
        name: `W${w + 1} S${n}`,
        blocks: [
          {
            label: "A",
            items: [
              {
                kind: "all",
                label: "A1",
                exercises: [{ exercise: row, sets: [{ kind: "reps", reps: 8 }] }],
              },
            ],
          },
        ],
      })),
    })),
  } as unknown as Layout;
}

async function online(title: string, values: Record<string, unknown>): Promise<string> {
  const id = await create(admin, PROGRAM, {
    title,
    kind: "course",
    sessionsPerWeek: 2,
    startLevel: "first",
    layout: layout(),
    ...values,
  });
  await run("record.publish", { object: PROGRAM, id }, staff(admin));
  return id;
}

interface Assigned {
  assignmentId: string;
  sessions: number;
  startDate: string;
  waiting?: string | null;
}
const give = (programId: string, who: CustomerPrincipal) =>
  run<Assigned>(
    "x.programs.assign",
    { programId, personId: who.personId, startDate: TODAY },
    staff(admin),
  );
const todayOf = (who: CustomerPrincipal, day = TODAY) =>
  run<{ sessions: { name: string; number: number | null }[] }>(
    "x.programs.today",
    { date: day },
    as(who),
  );

interface Listed {
  programs: {
    id: string;
    starts: string;
    people: number;
    byWeek: number[];
    later: number;
    waiting: number;
    waitingPeople?: { personId: string; name: string | null }[];
    ownDates: string[];
  }[];
}

beforeAll(async () => {
  admin = await createAdmin();
  await installPrograms(admin);
  row = await create(admin, EXERCISE, { name: "Ring row", measure: "reps" });
}, 120_000);

describe("when a person starts an online program", () => {
  it("on one date for everyone: nothing is today's until the date", async () => {
    const date = addDays(TODAY, 10);
    const program = await online("Kettlebell month", { starts: "date", startsOn: date });
    const a = await createCustomer(admin, "start-date-a");
    const out = await give(program, a);
    expect(out).toMatchObject({ startDate: date, sessions: 8 });
    expect((await todayOf(a)).sessions).toEqual([]);
    expect((await todayOf(a, date)).sessions.map((s) => s.name)).toEqual(["W1 S1"]);
    const list = await run<Listed>("x.programs.onlineList", { programId: program }, staff(admin));
    expect(list.programs[0]).toMatchObject({ starts: "date", people: 1, later: 1, waiting: 0 });
  });

  it("a late joiner begins at the week everyone is on", async () => {
    // It started nine days ago: everyone is in week 2.
    const program = await online("Already going", {
      starts: "date",
      startsOn: addDays(TODAY, -9),
    });
    const a = await createCustomer(admin, "start-late-a");
    const out = await give(program, a);
    expect(out).toMatchObject({ startDate: addDays(TODAY, -9), sessions: 6 });
    expect((await todayOf(a)).sessions.map((s) => [s.number, s.name])).toEqual([[3, "W2 S1"]]);
    const list = await run<Listed>("x.programs.onlineList", { programId: program }, staff(admin));
    expect(list.programs[0]?.byWeek).toEqual([0, 1, 0, 0]);
  });

  it("so long after the day they get it", async () => {
    const program = await online("After a week", {
      starts: "rule",
      startRule: { n: 1, unit: "weeks", side: "after", from: "got" },
    });
    const a = await createCustomer(admin, "start-after-a");
    expect(await give(program, a)).toMatchObject({ startDate: addDays(TODAY, 7), sessions: 8 });
  });

  it("counted back from a date of their own: they wait until the date is kept", async () => {
    const program = await online("Peak for the day", {
      starts: "rule",
      startRule: { n: 6, unit: "weeks", side: "before", from: "own", own: "Competition" },
    });
    const a = await createCustomer(admin, "start-own-a", "Ada");
    const held = await give(program, a);
    expect(held).toMatchObject({ sessions: 0, waiting: "own" });
    expect((await todayOf(a)).sessions).toEqual([]);
    const before = await run<Listed>("x.programs.onlineList", { programId: program }, staff(admin));
    expect(before.programs[0]).toMatchObject({ people: 1, waiting: 1 });
    expect(before.programs[0]?.waitingPeople).toEqual([{ personId: a.personId, name: "Ada" }]);
    expect(before.programs[0]?.ownDates).toContain("Competition");

    // Their competition is in ten weeks: week 1 is six weeks before it.
    const competition = addDays(TODAY, 70);
    const kept = await run<{ started: number }>(
      "x.programs.keyDateSet",
      { personId: a.personId, name: "Competition", date: competition },
      staff(admin),
    );
    expect(kept.started).toBe(1);
    const theirs = await run<{ items: { id: string; values: Record<string, unknown> }[] }>(
      "record.list",
      {
        object: ASSIGNMENT,
        filter: {
          and: [
            { field: "person", op: "eq", value: a.personId },
            { field: "program", op: "eq", value: program },
          ],
        },
        sort: { field: "state", direction: "asc" },
      },
      staff(admin),
    );
    expect(theirs.items.map((x) => [x.values.state, x.values.startDate]).sort()).toEqual(
      [
        ["active", addDays(competition, -42)],
        ["cancelled", TODAY],
      ].sort(),
    );
    const sessions = await run<{ items: unknown[] }>(
      "record.list",
      { object: SESSION, filter: { field: "person", op: "eq", value: a.personId } },
      staff(admin),
    );
    expect(sessions.items).toHaveLength(8);
    const after = await run<Listed>("x.programs.onlineList", {}, staff(admin));
    expect(after.programs.find((p) => p.id === program)).toMatchObject({ waiting: 0, later: 1 });
  });

  it("a member reads what their program waits for and keeps their own date, never another person's", async () => {
    const program = await online("Peak, members", {
      starts: "rule",
      startRule: { n: 2, unit: "weeks", side: "before", from: "own", own: "Competition" },
    });
    const m = await createCustomer(admin, "start-mine", "Mo");
    const other = await createCustomer(admin, "start-other", "Ola");
    expect(await give(program, m)).toMatchObject({ waiting: "own" });
    type Mine = {
      waiting: { title: string; on: string | null; name: string | null; kept: string | null }[];
      later: { title: string; startDate: string }[];
    };
    const before = await run<Mine>("x.programs.startsMine", {}, as(m));
    expect(before.waiting).toEqual([
      expect.objectContaining({
        title: "Peak, members",
        on: "own",
        name: "Competition",
        kept: null,
      }),
    ]);
    expect((await run<Mine>("x.programs.startsMine", {}, as(other))).waiting).toEqual([]);

    expect(
      await refusal(
        run(
          "x.programs.keyDateSet",
          { personId: other.personId, name: "Competition", date: addDays(TODAY, 70) },
          as(m),
        ),
      ),
    ).toMatchObject({ inner: "invalid_input" });
    const kept = await run<{ id: string; started: number }>(
      "x.programs.keyDateSet",
      { name: "Competition", date: addDays(TODAY, 70) },
      as(m),
    );
    expect(kept.started).toBe(0);
    const record = await run<{ values: Record<string, unknown> }>(
      "record.get",
      { object: "programs.keydate", id: kept.id },
      staff(admin),
    );
    expect(record.values).toMatchObject({ person: m.personId, date: addDays(TODAY, 70) });
    // The date is theirs to change.
    await run("x.programs.keyDateSet", { name: "Competition", date: addDays(TODAY, 77) }, as(m));
    const after = await run<Mine>("x.programs.startsMine", {}, as(m));
    expect(after.waiting[0]?.kept).toBe(addDays(TODAY, 77));
    // What the automation then does (startOnDate), as the extension's tool does it for staff.
    const started = await run<{ started: unknown[] }>(
      "x.programs.onlineStartWaiting",
      { personId: m.personId },
      staff(admin),
    );
    expect(started.started).toHaveLength(1);
    const later = await run<Mine>("x.programs.startsMine", {}, as(m));
    expect(later.waiting).toEqual([]);
    expect(later.later).toEqual([
      expect.objectContaining({ title: "Peak, members", startDate: addDays(TODAY, 63) }),
    ]);
  });
});
