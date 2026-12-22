// A coach's client and an online program's start (stage 101, ADR 1360), against the SDK's test
// host: clientProgram, clientRefresh, clientDid, clients, clientUndo, and onlineList,
// onlineStartWaiting, keyDateSet. The real host (permissions, versions, the customer's own view)
// is apps/runner/test/programs-clients.test.ts and programs-online-start.test.ts.
import { createTestHost } from "@composable-os/sdk/testing";
import { afterEach, describe, expect, it, vi } from "vitest";
import programs from "../index.ts";
import type { Layout } from "../layout.ts";

const STAFF = { kind: "staff", userId: "usr_admin", name: "Sam Owner" } as const;
const row = "rec_row";

/** Two sessions a week, named by week and number. */
const layout = (weeks: number): Layout =>
  ({
    weeks: Array.from({ length: weeks }, (_, w) => ({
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
  }) as unknown as Layout;

function hostWith() {
  return createTestHost(programs, {
    operations: { "settings.timezone": () => ({ timezone: "Australia/Sydney", chosen: true }) },
    records: {
      person: [
        { id: "per_ada", name: "Ada", createdAt: "2026-11-01T00:00:00Z" },
        { id: "per_bo", name: "Bo", createdAt: "2026-11-01T00:00:00Z" },
      ],
      "programs.exercise": [{ id: row, name: "Ring row", measure: "reps" }],
      "programs.progression": [
        { id: "rec_lever", name: "Front lever", ladder: { levels: [{ exercise: row }] } },
      ],
      "programs.client": [
        { id: "rec_ada", name: "Ada", people: ["per_ada"], days: ["mon", "thu"] },
      ],
      "programs.program": [
        {
          id: "rec_peak",
          title: "Peak for the day",
          kind: "course",
          state: "draft",
          sessionsPerWeek: 2,
          startLevel: "first",
          starts: "rule",
          startRule: { n: 2, unit: "weeks", side: "before", from: "own", own: "Competition" },
          layout: layout(2),
        },
      ],
    },
  });
}
type Host = ReturnType<typeof hostWith>;

/** One in the afternoon in Sydney on `day`. */
const at = (day: string) => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date(`${day}T02:00:00Z`));
};
afterEach(() => {
  vi.useRealTimers();
});

const rows = (host: Host, object: string) => [...(host.records.get(object)?.values() ?? [])];
const run = <T>(host: Host, tool: string, input: Record<string, unknown>) =>
  host.runTool<T>(tool, input, { caller: STAFF });

interface Started {
  programId: string;
  assignmentIds: string[];
  startDate: string;
  endDate: string;
  sessions: number;
  madeProgram: boolean;
}

describe("a client's program", () => {
  it("clientProgram starts it on their training days; clientRefresh carries a save to the sessions not done", async () => {
    const host = hostWith();
    // A Monday.
    at("2026-12-07");
    const started = await run<Started>(host, "clientProgram", {
      clientId: "rec_ada",
      title: "Strength block",
      weeks: 2,
    });
    expect(started).toMatchObject({ madeProgram: true, sessions: 4, startDate: "2026-12-07" });
    expect(
      rows(host, "programs.session")
        .map((s) => s.date)
        .sort(),
    ).toEqual(["2026-12-07", "2026-12-10", "2026-12-14", "2026-12-17"]);

    host.records.get("programs.program")?.set(started.programId, {
      ...(host.records.get("programs.program")?.get(started.programId) as { id: string }),
      layout: layout(1),
    });
    const out = await run<{ refreshed: { sessions: number }[]; staleSessionIds: string[] }>(
      host,
      "clientRefresh",
      { programId: started.programId },
    );
    expect(out.refreshed).toHaveLength(1);
    expect(out.refreshed[0]?.sessions).toBe(2);
    expect(out.staleSessionIds).toHaveLength(2);
    const kept = rows(host, "programs.session").filter((s) => !out.staleSessionIds.includes(s.id));
    expect(kept.map((s) => s.name).sort()).toEqual(["W1 S1", "W1 S2"]);
  });

  it("clientProgram pressed twice at once lines the week up once", async () => {
    const host = hostWith();
    at("2026-12-07");
    const press = () =>
      run<Started>(host, "clientProgram", {
        clientId: "rec_ada",
        title: "Strength block",
        weeks: 2,
      });
    const both = await Promise.allSettled([press(), press()]);
    expect(both.map((r) => r.status).sort()).toEqual(["fulfilled", "rejected"]);
    const refused = both.find((r) => r.status === "rejected") as PromiseRejectedResult;
    expect(String(refused.reason)).toMatch(/starts then/);
    const live = rows(host, "programs.assignment").filter((a) => a.state !== "cancelled");
    expect(live.map((a) => [a.state, a.startDate])).toEqual([["active", "2026-12-07"]]);
    expect(rows(host, "programs.session")).toHaveLength(4);
    // The program the second press made is taken back with it.
    expect(rows(host, "programs.program").filter((p) => p.kind === "client")).toHaveLength(1);
  });

  it("clients lists them with the program now and next; clientDid reads a session; clientUndo takes the next one back", async () => {
    const host = hostWith();
    at("2026-12-07");
    const started = await run<Started>(host, "clientProgram", {
      clientId: "rec_ada",
      title: "Strength block",
      weeks: 2,
    });
    const next = await run<Started>(host, "clientProgram", {
      clientId: "rec_ada",
      title: "After that",
      weeks: 1,
      next: true,
    });
    expect(next.startDate).toBe("2026-12-21");

    const list = await run<{
      clients: {
        id: string;
        now: { programId: string } | null;
        next: { programId: string; startDate: string }[];
      }[];
    }>(host, "clients", { clientId: "rec_ada" });
    expect(list.clients[0]).toMatchObject({
      id: "rec_ada",
      now: { programId: started.programId },
      next: [{ programId: next.programId, startDate: "2026-12-21" }],
    });

    const did = await run<{ people: { personId: string; state: string | null; did: unknown[] }[] }>(
      host,
      "clientDid",
      { programId: started.programId, clientId: "rec_ada", week: 1, position: 0 },
    );
    expect(did.people).toEqual([expect.objectContaining({ personId: "per_ada", did: [] })]);

    const undone = await run<{
      cancelled: number;
      staleSessionIds: string[];
      removableProgramId: string | null;
    }>(host, "clientUndo", {
      clientId: "rec_ada",
      programId: next.programId,
      removeProgram: true,
    });
    expect(undone).toMatchObject({ cancelled: 1, removableProgramId: next.programId });
    expect(undone.staleSessionIds).toHaveLength(next.sessions);
  });
});

describe("an online program counted back from a date of the person's own", () => {
  interface Listed {
    programs: { id: string; people: number; waiting: number; later: number; ownDates: string[] }[];
  }

  it("the person waits; keyDateSet keeps the date and starts them; onlineList counts both", async () => {
    const host = hostWith();
    at("2026-12-07");
    host.publish("programs.program", "rec_peak");
    const held = await run<{ sessions: number; waiting?: string | null }>(host, "assign", {
      programId: "rec_peak",
      personId: "per_ada",
      startDate: "2026-12-07",
    });
    expect(held).toMatchObject({ sessions: 0, waiting: "own" });
    const before = await run<Listed>(host, "onlineList", { programId: "rec_peak" });
    expect(before.programs[0]).toMatchObject({ people: 1, waiting: 1 });
    expect(before.programs[0]?.ownDates).toContain("Competition");

    // Nothing to start while the date is not kept.
    expect(
      await run<{ started: unknown[]; waiting: number }>(host, "onlineStartWaiting", {
        programId: "rec_peak",
      }),
    ).toEqual({ started: [], waiting: 1, notStarted: [] });

    const kept = await run<{ started: number }>(host, "keyDateSet", {
      personId: "per_ada",
      name: "Competition",
      date: "2027-02-01",
    });
    expect(kept.started).toBe(1);
    const live = rows(host, "programs.assignment").filter((a) => a.state !== "cancelled");
    expect(live.map((a) => a.startDate)).toEqual(["2027-01-18"]);
    const after = await run<Listed>(host, "onlineList", { programId: "rec_peak" });
    expect(after.programs[0]).toMatchObject({ waiting: 0, later: 1 });
  });
});

describe("starting the people who waited, when two runs meet or one cannot be given it", () => {
  const waitingFor = async (host: Host) => {
    host.publish("programs.program", "rec_peak");
    const input = { programId: "rec_peak", personId: "per_ada", startDate: "2026-12-07" };
    const held = await run<{ assignmentId: string }>(host, "assign", input);
    // Given again while they wait: the same entry, not a second.
    expect(await run<{ assignmentId: string }>(host, "assign", input)).toMatchObject({
      assignmentId: held.assignmentId,
      waiting: "own",
    });
    expect(rows(host, "programs.assignment")).toHaveLength(1);
    host.records.set(
      "programs.keydate",
      new Map([
        ["rec_kd", { id: "rec_kd", person: "per_ada", name: "Competition", date: "2027-02-01" }],
      ]),
    );
  };
  const live = (host: Host) =>
    rows(host, "programs.assignment").filter((a) => a.state !== "cancelled");

  it("two runs at once start a person once, and a call repeated gives the same program", async () => {
    const host = hostWith();
    at("2026-12-07");
    await waitingFor(host);
    const [one, two] = await Promise.all([
      run<{ started: unknown[] }>(host, "onlineStartWaiting", { personId: "per_ada" }),
      run<{ started: unknown[] }>(host, "onlineStartWaiting", { programId: "rec_peak" }),
    ]);
    expect(one.started.length + two.started.length).toBe(1);
    expect(live(host).map((a) => [a.state, a.startDate])).toEqual([["active", "2027-01-18"]]);
    expect(rows(host, "programs.session")).toHaveLength(4);

    // The same program, person and start given again: the one they have, and no new session.
    const again = await run<{ assignmentId: string }>(host, "assign", {
      programId: "rec_peak",
      personId: "per_ada",
      startDate: "2026-12-07",
    });
    expect(again.assignmentId).toBe(live(host)[0]?.id);
    expect(live(host)).toHaveLength(1);
    expect(rows(host, "programs.session")).toHaveLength(4);
  });

  it("someone the program cannot be given to waits on, and is named", async () => {
    const host = hostWith();
    at("2026-12-07");
    await waitingFor(host);
    // The person removed since: giving them the program fails.
    host.records.get("person")?.delete("per_ada");
    const out = await run<{
      started: unknown[];
      waiting: number;
      notStarted: { personId: string; programId: string }[];
    }>(host, "onlineStartWaiting", { programId: "rec_peak" });
    expect(out.started).toEqual([]);
    expect(out.waiting).toBe(1);
    expect(out.notStarted).toMatchObject([{ personId: "per_ada", programId: "rec_peak" }]);
    expect(
      live(host).map((a) => [a.state, a.waitingOn, a.waitingName, a.startingFrom ?? null]),
    ).toEqual([["waiting", "own", "Competition", null]]);
    expect(rows(host, "programs.session")).toEqual([]);
  });

  it("a run that stopped part-way leaves the person waiting, and they are started the next day, once", async () => {
    const host = hostWith();
    at("2026-12-07");
    await waitingFor(host);
    // As a run leaves it when it stops after taking the entry: taken today, nothing given.
    const entry = rows(host, "programs.assignment")[0] as { id: string };
    host.records
      .get("programs.assignment")
      ?.set(entry.id, { ...entry, state: "starting", claimedOn: "2026-12-07" });
    const listed = await run<{ programs: { waiting: number; people: number }[] }>(
      host,
      "onlineList",
      { programId: "rec_peak" },
    );
    expect(listed.programs[0]).toMatchObject({ waiting: 1, people: 1 });
    // Today it is that run's: left alone, still counted as waiting.
    expect(
      await run<{ started: unknown[]; waiting: number }>(host, "onlineStartWaiting", {}),
    ).toMatchObject({ started: [], waiting: 1 });
    expect(live(host).map((a) => a.state)).toEqual(["starting"]);

    at("2026-12-08");
    const next = await run<{ started: unknown[] }>(host, "onlineStartWaiting", {});
    expect(next.started).toHaveLength(1);
    expect(live(host).map((a) => [a.state, a.startDate])).toEqual([["active", "2027-01-18"]]);
    expect(rows(host, "programs.session")).toHaveLength(4);
  });

  it("a run that stopped after giving the program: the next day's try finds it, and gives no second", async () => {
    const host = hostWith();
    // The program starts the day they get it, once a date of theirs is known.
    const peak = host.records.get("programs.program")?.get("rec_peak") as { id: string };
    host.records.get("programs.program")?.set("rec_peak", {
      ...peak,
      startRule: { n: 0, unit: "days", side: "after", from: "own", own: "Competition" },
    });
    at("2026-12-07");
    await waitingFor(host);
    host.records.set(
      "programs.keydate",
      new Map([
        ["rec_kd", { id: "rec_kd", person: "per_ada", name: "Competition", date: "2026-12-01" }],
      ]),
    );
    const first = await run<{ started: { assignmentId: string }[] }>(
      host,
      "onlineStartWaiting",
      {},
    );
    expect(first.started).toHaveLength(1);
    const sessions = rows(host, "programs.session").length;
    // As the run leaves it when it stops before ending the entry that waited.
    const entry = rows(host, "programs.assignment").find((a) => a.state === "cancelled") as {
      id: string;
    };
    host.records.get("programs.assignment")?.set(entry.id, { ...entry, state: "starting" });

    at("2026-12-08");
    const next = await run<{ started: { assignmentId: string }[] }>(host, "onlineStartWaiting", {});
    expect(next.started.map((s) => s.assignmentId)).toEqual([first.started[0]?.assignmentId]);
    expect(live(host).map((a) => a.state)).toEqual(["active"]);
    expect(rows(host, "programs.session")).toHaveLength(sessions);
  });

  it("onlineList offers the dates the programs' rules name, never a name on a person's date", async () => {
    const host = hostWith();
    at("2026-12-07");
    host.records.set(
      "programs.keydate",
      new Map([
        ["rec_kd", { id: "rec_kd", person: "per_bo", name: "Anything", date: "2027-02-01" }],
      ]),
    );
    const listed = await run<{ programs: { ownDates: string[] }[] }>(host, "onlineList", {});
    expect(listed.programs[0]?.ownDates).toEqual(["Competition"]);
  });

  it("a member keeps only a date one of their programs waits for", async () => {
    const made: Record<string, unknown>[] = [];
    const host: Host = createTestHost(programs, {
      operations: {
        "settings.timezone": () => ({ timezone: "Australia/Sydney", chosen: true }),
        "my.list": (input) => {
          const tests = ((input.filter as { and?: unknown[] } | undefined)?.and ??
            (input.filter ? [input.filter] : [])) as {
            field: string;
            op: string;
            value: unknown;
          }[];
          const items = rows(host, String(input.object))
            .filter((r) =>
              tests.every((c) =>
                c.op === "in"
                  ? (c.value as unknown[]).includes((r as Record<string, unknown>)[c.field])
                  : (r as Record<string, unknown>)[c.field] === c.value,
              ),
            )
            .map((r) => ({ object: String(input.object), id: String(r.id), values: r }));
          return { items, nextCursor: null };
        },
        "my.create": (input) => {
          made.push(input.values as Record<string, unknown>);
          return { object: String(input.object), id: "rec_mine", values: input.values };
        },
      },
      records: {
        "programs.assignment": [
          {
            id: "rec_wait",
            person: "per_ada",
            state: "waiting",
            waitingOn: "own",
            waitingName: "Competition",
          },
        ],
      },
    });
    at("2026-12-07");
    const member = (name: string) =>
      host.runTool("keyDateSet", { name, date: "2027-02-01" }, { caller: { kind: "customer" } });
    await expect(member("My own words")).rejects.toThrow(/waits for this date/);
    expect(made).toEqual([]);
    expect(await member("Competition")).toEqual({ id: "rec_mine", started: 0 });
    expect(made).toEqual([{ name: "Competition", date: "2027-02-01" }]);
  });
});

describe("tools the older tests left to the real host", () => {
  it("programCopy copies a program with a link to it", async () => {
    const host = hostWith();
    const copy = await run<{ programId: string; copiedFrom: string }>(host, "programCopy", {
      programId: "rec_peak",
      title: "Peak, second group",
    });
    expect(copy.copiedFrom).toBe("rec_peak");
    expect(host.records.get("programs.program")?.get(copy.programId)).toMatchObject({
      title: "Peak, second group",
      kind: "course",
    });
  });

  it("levelPick refuses a level the progression lacks, and a person no online program has pick", async () => {
    const host = hostWith();
    await expect(
      run(host, "levelPick", { progressionId: "rec_lever", level: 3, personId: "per_ada" }),
    ).rejects.toThrow(/1 levels/);
    await expect(
      run(host, "levelPick", { progressionId: "rec_lever", level: 1, personId: "per_ada" }),
    ).rejects.toThrow();
    expect(rows(host, "programs.position")).toEqual([]);
  });
});

describe("an online program started and followed without staff", () => {
  // A member's own calls read through the seam, which the real host answers
  // (apps/runner/test/programs-online-start.test.ts); here the seam's list is the host's records.
  it("startsMine: what the member's program waits for, with the date they have kept", async () => {
    const mine = (host: Host, input: Record<string, unknown>) => {
      const filter = input.filter as
        | { field?: string; op?: string; value?: unknown; and?: never[] }
        | undefined;
      const tests = (filter?.and ?? (filter?.field ? [filter] : [])) as {
        field: string;
        op: string;
        value: unknown;
      }[];
      const items = rows(host, String(input.object))
        .filter((r) =>
          tests.every((c) =>
            c.op === "in"
              ? (c.value as unknown[]).includes((r as Record<string, unknown>)[c.field])
              : (r as Record<string, unknown>)[c.field] === c.value,
          ),
        )
        .map((r) => ({ object: String(input.object), id: String(r.id), values: r }));
      return { items, nextCursor: null };
    };
    const host: Host = createTestHost(programs, {
      operations: {
        "settings.timezone": () => ({ timezone: "Australia/Sydney", chosen: true }),
        "my.list": (input) => mine(host, input),
      },
      records: {
        "programs.assignment": [
          {
            id: "rec_wait",
            person: "per_ada",
            title: "Peak for the day",
            state: "waiting",
            numbered: true,
            waitingOn: "own",
            waitingName: "Competition",
          },
          {
            id: "rec_later",
            person: "per_ada",
            title: "Base, members for Ada",
            state: "active",
            numbered: true,
            startDate: "2027-01-04",
          },
        ],
        "programs.keydate": [
          { id: "rec_date", person: "per_ada", name: "Competition", date: "2027-03-01" },
        ],
        "programs.session": [{ id: "rec_s1", assignment: "rec_later", programTitle: "Base" }],
      },
    });
    at("2026-12-07");
    const out = await host.runTool(
      "startsMine",
      {},
      {
        caller: { kind: "customer" },
      },
    );
    expect(out).toEqual({
      today: "2026-12-07",
      waiting: [
        {
          assignmentId: "rec_wait",
          title: "Peak for the day",
          on: "own",
          name: "Competition",
          kept: "2027-03-01",
        },
      ],
      // A program that starts later goes by its own name, as its sessions carry it.
      later: [{ assignmentId: "rec_later", title: "Base", startDate: "2027-01-04" }],
    });
  });

  it("startOnDate starts the person who waited, once their date is kept", async () => {
    const host = hostWith();
    at("2026-12-07");
    host.publish("programs.program", "rec_peak");
    await run(host, "assign", {
      programId: "rec_peak",
      personId: "per_ada",
      startDate: "2026-12-07",
    });
    const held = rows(host, "programs.assignment")[0];
    expect(held).toMatchObject({ state: "waiting", waitingOn: "own", waitingName: "Competition" });
    host.records.set(
      "programs.keydate",
      new Map([
        [
          "rec_date",
          { id: "rec_date", name: "Competition", person: "per_ada", date: "2027-02-01" },
        ],
      ]),
    );
    const ran = await host.runAutomation("startOnDate", {
      record: { object: "programs.keydate", id: "rec_date" },
      action: "created",
    } as never);
    expect(ran.error).toBeNull();
    expect(ran.value).toEqual({ started: 1, waiting: 0 });
    const live = rows(host, "programs.assignment").filter((a) => a.state !== "cancelled");
    expect(live.map((a) => a.startDate)).toEqual(["2027-01-18"]);
  });

  it("afterTheLast gives the next program once the last session is done, and starts what waited for it", async () => {
    const host = hostWith();
    at("2026-12-07");
    const programsOf = host.records.get("programs.program");
    // "First" is followed by "Peak", and "Later" starts a week after First is finished.
    programsOf?.set("rec_first", {
      id: "rec_first",
      title: "First",
      kind: "course",
      state: "draft",
      sessionsPerWeek: 2,
      startLevel: "first",
      after: "rec_next",
      layout: layout(1),
    });
    programsOf?.set("rec_next", {
      id: "rec_next",
      title: "Next",
      kind: "course",
      state: "draft",
      sessionsPerWeek: 2,
      startLevel: "first",
      layout: layout(1),
    });
    programsOf?.set("rec_later", {
      id: "rec_later",
      title: "Later",
      kind: "course",
      state: "draft",
      sessionsPerWeek: 2,
      startLevel: "first",
      starts: "rule",
      startRule: { n: 1, unit: "weeks", side: "after", from: "finish", program: "rec_first" },
      layout: layout(1),
    });
    for (const id of ["rec_first", "rec_next", "rec_later"]) host.publish("programs.program", id);
    const give = (programId: string) =>
      run<{ assignmentId: string; waiting?: string | null }>(host, "assign", {
        programId,
        personId: "per_ada",
        startDate: "2026-12-07",
      });
    const first = await give("rec_first");
    expect((await give("rec_later")).waiting).toBe("finish");

    const sessions = rows(host, "programs.session").filter(
      (s) => s.assignment === first.assignmentId,
    );
    expect(sessions).toHaveLength(2);
    const finish = async (s: { id: string }) => {
      host.records
        .get("programs.session")
        ?.set(s.id, { ...s, state: "done", doneAt: "2026-12-07" });
      const ran = await host.runAutomation("afterTheLast", {
        record: { object: "programs.session", id: s.id },
        action: "updated",
      } as never);
      expect(ran.error).toBeNull();
      return ran.value as { finished: boolean; next?: string | null; started?: number };
    };
    // One session still to do: nothing follows yet.
    expect(await finish(sessions[0] as { id: string })).toEqual({ finished: false });
    const done = await finish(sessions[1] as { id: string });
    expect(done).toMatchObject({ finished: true, started: 1 });
    expect(done.next).toBeTruthy();

    const live = rows(host, "programs.assignment").filter(
      (a) => a.person === "per_ada" && a.state !== "cancelled" && a.state !== "waiting",
    );
    expect(live.map((a) => [a.title, a.startDate]).sort()).toEqual([
      ["First", "2026-12-07"],
      ["Later", "2026-12-14"],
      ["Next", "2026-12-07"],
    ]);
    // Finishing again gives nothing twice.
    expect((await finish(sessions[1] as { id: string })).next).toBeNull();
  });
});
