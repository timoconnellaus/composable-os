// A coach's client and an online program's start (stage 101, ADR 1350), against the SDK's test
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
    ).toEqual({ started: [], waiting: 1 });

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
