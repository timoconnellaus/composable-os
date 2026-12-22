// Stage 101 in the real host (ADR 1360): a coach's client, one person or a small group. Their
// program has no Publish: its sessions that are not done follow the program as it is changed, on
// the client's training days; the next program is lined up after it and can be taken back; the
// coach reads what each person did beside what was planned.
import type { ActingUser, CustomerPrincipal } from "@composable-os/core";
import { beforeAll, describe, expect, it } from "vitest";
import { addDays } from "../../../packs/programs/timetable.ts";
import { createAdmin } from "./helpers.ts";
import {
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
  twoWeeks,
} from "./programs-fixture.ts";

const CLIENT = "programs.client";

let admin: ActingUser;
let a: CustomerPrincipal;
let b: CustomerPrincipal;
let c: CustomerPrincipal;
let bank: { pike: string; row: string };
let solo: string;

interface Started {
  programId: string;
  startDate: string;
  endDate: string;
  weeks: number;
  madeProgram: boolean;
  assignmentIds: string[];
  sessions: number;
  shortened: { assignmentId: string; endDate: string; was: string | null }[];
  staleSessionIds: string[];
}
interface Refreshed {
  refreshed: { assignmentId: string; sessions: number; endDate: string }[];
  staleSessionIds: string[];
}
interface Row {
  id: string;
  values: Record<string, unknown>;
}
interface Place {
  week: number;
  position: number;
  number: number | null;
  name: string | null;
  date: string | null;
  people: { personId: string; state: string; on: string | null }[];
}
interface Clients {
  today: string;
  clients: {
    id: string;
    name: string;
    people: { id: string; name: string | null }[];
    days: number[];
    now: { programId: string; title: string; weeks: number; week: number | null } | null;
    next: { programId: string; title: string; startDate: string }[];
    upNext: Place | null;
    sessions?: Place[];
  }[];
}

async function sessionsOf(personId: string, programId: string): Promise<Row[]> {
  const page = await run<{ items: Row[] }>(
    "record.list",
    {
      object: SESSION,
      filter: {
        and: [
          { field: "person", op: "eq", value: personId },
          { field: "program", op: "eq", value: programId },
        ],
      },
      sort: { field: "number", direction: "asc" },
      limit: 100,
    },
    staff(admin),
  );
  return page.items;
}

const remove = async (ids: string[]) => {
  for (const id of ids) await run("record.delete", { object: SESSION, id }, staff(admin));
};

beforeAll(async () => {
  admin = await createAdmin();
  await installPrograms(admin);
  bank = {
    row: await create(admin, EXERCISE, { name: "Ring row", measure: "reps" }),
    pike: await create(admin, EXERCISE, { name: "Pike", measure: "reps" }),
  };
  a = await createCustomer(admin, "client-a", "Ada");
  b = await createCustomer(admin, "client-b", "Bo");
  c = await createCustomer(admin, "client-c", "Cy");
  solo = await create(admin, CLIENT, {
    name: "Ada",
    people: [a.personId],
    days: ["mon", "wed", "fri"],
  });
}, 120_000);

describe("a client's program", () => {
  let started: Started;

  it("starts this week with a session on each training day, and needs no publishing", async () => {
    started = await run<Started>(
      "x.programs.clientProgram",
      { clientId: solo, title: "Strength block", weeks: 2 },
      staff(admin),
    );
    expect(started).toMatchObject({ weeks: 2, madeProgram: true, sessions: 6, shortened: [] });
    expect(started.endDate).toBe(addDays(started.startDate, 13));
    const sessions = await sessionsOf(a.personId, started.programId);
    expect(sessions.map((s) => [s.values.number, s.values.date])).toEqual([
      [1, started.startDate],
      [2, addDays(started.startDate, 2)],
      [3, addDays(started.startDate, 4)],
      [4, addDays(started.startDate, 7)],
      [5, addDays(started.startDate, 9)],
      [6, addDays(started.startDate, 11)],
    ]);
    const program = await run<Row>(
      "record.get",
      { object: PROGRAM, id: started.programId },
      staff(admin),
    );
    expect(program.values).toMatchObject({ kind: "client", client: solo, person: a.personId });
  });

  it("a saved change reaches the sessions not done, and names the ones the program lost", async () => {
    await run(
      "record.update",
      { object: PROGRAM, id: started.programId, values: { layout: twoWeeks(bank) } },
      staff(admin),
    );
    const out = await run<Refreshed>(
      "x.programs.clientRefresh",
      { programId: started.programId },
      staff(admin),
    );
    expect(out.refreshed).toEqual([
      { assignmentId: started.assignmentIds[0], sessions: 4, endDate: started.endDate },
    ]);
    expect(out.staleSessionIds).toHaveLength(2);
    await remove(out.staleSessionIds);
    const sessions = await sessionsOf(a.personId, started.programId);
    expect(sessions.map((s) => [s.values.name, s.values.date])).toEqual([
      ["Press 1", started.startDate],
      ["Pull 1", addDays(started.startDate, 2)],
      ["Press 2", addDays(started.startDate, 7)],
      ["Pull 2", addDays(started.startDate, 9)],
    ]);
  });

  it("a session that is done stays as it was done", async () => {
    const [first] = await sessionsOf(a.personId, started.programId);
    await run(
      "x.programs.logAdd",
      { sessionId: first?.id, item: "A1", setNumber: 1, actual: { reps: 8, load: 22.5 } },
      as(a),
    );
    await run("x.programs.sessionComplete", { sessionId: first?.id, state: "done" }, as(a));
    const layout = twoWeeks(bank);
    for (const week of layout.weeks) for (const s of week.sessions) s.name = `New ${s.name}`;
    await run(
      "record.update",
      { object: PROGRAM, id: started.programId, values: { layout } },
      staff(admin),
    );
    const out = await run<Refreshed>(
      "x.programs.clientRefresh",
      { programId: started.programId },
      staff(admin),
    );
    expect(out.staleSessionIds).toEqual([]);
    const sessions = await sessionsOf(a.personId, started.programId);
    expect(sessions.map((s) => [s.values.name, s.values.state])).toEqual([
      ["Press 1", "done"],
      ["New Pull 1", "planned"],
      ["New Press 2", "planned"],
      ["New Pull 2", "planned"],
    ]);
  });

  it("their sessions move when their training days change", async () => {
    await run(
      "record.update",
      { object: CLIENT, id: solo, values: { days: ["tue", "thu"] } },
      staff(admin),
    );
    await run<Refreshed>("x.programs.clientRefresh", { clientId: solo }, staff(admin));
    const sessions = await sessionsOf(a.personId, started.programId);
    expect(sessions.map((s) => s.values.date)).toEqual([
      // Done on the day it was planned for.
      started.startDate,
      addDays(started.startDate, 3),
      addDays(started.startDate, 8),
      addDays(started.startDate, 10),
    ]);
  });

  it("the coach reads what the person did beside the plan, or their last time", async () => {
    const read = (week: number) =>
      run<{
        people: {
          personId: string;
          state: string | null;
          did: { exerciseId: string; sets: { reps: number | null; load: number | null }[] }[];
          last: { week: number; did: { exerciseId: string }[] } | null;
        }[];
      }>(
        "x.programs.clientDid",
        { programId: started.programId, clientId: solo, week, position: 0 },
        staff(admin),
      );
    const done = await read(1);
    expect(done.people).toHaveLength(1);
    expect(done.people[0]).toMatchObject({ personId: a.personId, state: "done", last: null });
    expect(done.people[0]?.did).toEqual([
      { exerciseId: bank.row, sets: [expect.objectContaining({ reps: 8, load: 22.5 })] },
    ]);
    const coming = await read(2);
    expect(coming.people[0]).toMatchObject({ state: "planned", did: [] });
    expect(coming.people[0]?.last).toMatchObject({ week: 1, did: [{ exerciseId: bank.row }] });
  });

  it("the next program is lined up after it, read in the coach's list, and taken back", async () => {
    const next = await run<Started>(
      "x.programs.clientProgram",
      { clientId: solo, title: "Peak block", weeks: 4 },
      staff(admin),
    );
    expect(next.startDate).toBe(addDays(started.startDate, 14));
    expect(next.shortened).toEqual([]);
    // Two programs cannot start the same week.
    expect(
      await refusal(
        run(
          "x.programs.clientProgram",
          { clientId: solo, title: "Another", startDate: next.startDate },
          staff(admin),
        ),
      ),
    ).toMatchObject({ inner: "invalid_input" });

    const list = await run<Clients>("x.programs.clients", { clientId: solo }, staff(admin));
    const client = list.clients[0];
    expect(client).toMatchObject({
      id: solo,
      name: "Ada",
      days: [2, 4],
      now: { programId: started.programId, title: "Strength block", weeks: 2 },
      next: [{ programId: next.programId, title: "Peak block", startDate: next.startDate }],
    });
    expect(client?.sessions).toHaveLength(4);
    expect(client?.sessions?.[0]).toMatchObject({ week: 1, position: 0, name: "Press 1" });
    expect(client?.sessions?.[0]?.people).toEqual([
      { personId: a.personId, state: "done", on: expect.any(String) },
    ]);

    const undone = await run<{
      cancelled: number;
      staleSessionIds: string[];
      removableProgramId: string | null;
    }>(
      "x.programs.clientUndo",
      { clientId: solo, programId: next.programId, removeProgram: true },
      staff(admin),
    );
    expect(undone).toMatchObject({ cancelled: 1, removableProgramId: next.programId });
    expect(undone.staleSessionIds).toHaveLength(next.sessions);
    await remove(undone.staleSessionIds);
    await run("record.delete", { object: PROGRAM, id: next.programId }, staff(admin));
    const after = await run<Clients>("x.programs.clients", { clientId: solo }, staff(admin));
    expect(after.clients[0]?.next).toEqual([]);
  });

  it("a program that starts while another runs ends it the day before", async () => {
    const cutIn = await run<Started>(
      "x.programs.clientProgram",
      {
        clientId: solo,
        title: "Change of plan",
        weeks: 2,
        startDate: addDays(started.startDate, 7),
      },
      staff(admin),
    );
    expect(cutIn.shortened).toEqual([
      {
        assignmentId: started.assignmentIds[0],
        endDate: addDays(started.startDate, 6),
        was: started.endDate,
      },
    ]);
    // Week 2 of the first program will not be done.
    expect(cutIn.staleSessionIds).toHaveLength(2);
    await remove(cutIn.staleSessionIds);
    // A later save of the first program does not bring its second week back.
    const out = await run<Refreshed>(
      "x.programs.clientRefresh",
      { programId: started.programId },
      staff(admin),
    );
    expect(out.refreshed[0]?.endDate).toBe(addDays(started.startDate, 6));
    await remove(out.staleSessionIds);
    expect(await sessionsOf(a.personId, started.programId)).toHaveLength(2);
  });
});

describe("a small group", () => {
  it("is one client on one program: each person has its sessions, numbered without set days", async () => {
    const group = await create(admin, CLIENT, {
      name: "Bo and Cy",
      people: [b.personId, c.personId],
    });
    const library = await create(admin, PROGRAM, {
      title: "Pairs",
      kind: "client",
      layout: twoWeeks(bank),
    });
    const started = await run<Started>(
      "x.programs.clientProgram",
      { clientId: group, programId: library },
      staff(admin),
    );
    // A copy for the group: the library's program is not theirs to change.
    expect(started.madeProgram).toBe(true);
    expect(started.programId).not.toBe(library);
    expect(started.assignmentIds).toHaveLength(2);
    expect(started.sessions).toBe(8);
    for (const who of [b, c]) {
      const sessions = await sessionsOf(who.personId, started.programId);
      expect(sessions.map((s) => s.values.number)).toEqual([1, 2, 3, 4]);
    }
    const [first] = await sessionsOf(b.personId, started.programId);
    await run("x.programs.sessionComplete", { sessionId: first?.id, state: "done" }, as(b));
    const list = await run<Clients>("x.programs.clients", { clientId: group }, staff(admin));
    const client = list.clients[0];
    expect(client?.people.map((p) => p.id)).toEqual([b.personId, c.personId]);
    expect(client?.sessions?.[0]?.date).toBeNull();
    expect(client?.sessions?.[0]?.people.map((p) => [p.personId, p.state])).toEqual([
      [b.personId, "done"],
      [c.personId, "planned"],
    ]);
    // Up next is the first session nobody has done.
    expect(client?.upNext).toMatchObject({ week: 1, position: 1 });
  });
});

describe("a client added with a person who is not on file", () => {
  it("person.createWith makes the person and the client together, keeping the people already given", async () => {
    const made = await run<{ personId: string; id: string }>(
      "person.createWith",
      {
        person: { givenName: "Dee", familyName: "Newcombe" },
        object: CLIENT,
        field: "people",
        values: { name: "Bo and Dee", people: [b.personId], days: ["tue"] },
      },
      staff(admin),
    );
    const client = await run<Row>("record.get", { object: CLIENT, id: made.id }, staff(admin));
    expect(client.values).toMatchObject({
      name: "Bo and Dee",
      people: [b.personId, made.personId],
      days: ["tue"],
    });
  });

  it("refuses someone who may be on file already, and leaves no client behind", async () => {
    const before = await run<{ items: Row[] }>("record.list", { object: CLIENT }, staff(admin));
    const refused = await refusal(
      run(
        "person.createWith",
        {
          person: { givenName: "Dee", familyName: "Newcombe" },
          object: CLIENT,
          field: "people",
          values: { name: "Dee Newcombe", people: [] },
        },
        staff(admin),
      ),
    );
    expect(refused).toMatchObject({ code: "conflict" });
    const after = await run<{ items: Row[] }>("record.list", { object: CLIENT }, staff(admin));
    expect(after.items).toHaveLength(before.items.length);
  });
});
