// Online programs and reuse on the SDK's test host (stage 93 step 19). The real host (numbered
// sessions, a member's pick, the counts) is apps/runner/test/programs-online.test.ts.
import { createTestHost } from "@composable-os/sdk/testing";
import { describe, expect, it } from "vitest";
import { programSetupOf } from "../client/index.ts";
import programs from "../index.ts";
import { dataOf, PROGRAM_DATA } from "../program-data.ts";

const STAFF = { kind: "staff", userId: "usr_coach", name: "Coach Sam" } as const;

describe("an online program as data", () => {
  it("takes online as its kind, with its set-up, and reads back as stored", () => {
    const parsed = PROGRAM_DATA.parse({
      title: "Front lever at home",
      kind: "online",
      sessionsPerWeek: 3,
      where: "home",
      startLevel: "pick",
      weeks: [{ sessions: [] }],
    });
    expect(parsed).toMatchObject({ kind: "online", sessionsPerWeek: 3, startLevel: "pick" });
    const back = dataOf(
      {
        title: "Front lever at home",
        kind: "course",
        sessionsPerWeek: 3,
        where: "home",
        startLevel: "pick",
      },
      { weeks: [{ sessions: [] }] },
    );
    expect(back).toMatchObject({
      kind: "course",
      sessionsPerWeek: 3,
      where: "home",
      startLevel: "pick",
    });
    expect(programSetupOf({ kind: "course", where: "gym", library: true })).toMatchObject({
      kind: "course",
      where: "gym",
      startLevel: null,
      library: true,
    });
  });
});

describe("programCopy and levelPick on the test host", () => {
  const host = () =>
    createTestHost(programs, {
      validate: { knownObjects: ["bookings.classtype"] },
      records: {
        "programs.program": [
          {
            id: "prg_online",
            title: "Front lever at home",
            kind: "course",
            sessionsPerWeek: 3,
            startLevel: "pick",
            layout: { weeks: [{ sessions: [] }] },
          },
        ],
        "programs.exercise": [{ id: "ex_tuck", name: "Tuck lever", measure: "hold" }],
      },
    });

  it("programCopy makes a linked copy, in the library when asked", async () => {
    const h = host();
    const out = await h.runTool<{ programId: string; copiedFrom: string }>(
      "programCopy",
      { programId: "prg_online", title: "For the gym", library: true },
      { caller: STAFF },
    );
    expect(out.copiedFrom).toBe("prg_online");
    expect(h.records.get("programs.program")?.get(out.programId)).toMatchObject({
      title: "For the gym",
      kind: "course",
      copiedFrom: "prg_online",
      library: true,
      sessionsPerWeek: 3,
    });
  });

  it("levelPick refuses a person no online program has pick on that progression", async () => {
    const h = host();
    const { progressionId } = await h.runTool<{ progressionId: string }>(
      "progressionWrite",
      { name: "Front lever", levels: [{ exercise: "ex_tuck" }, { exercise: "Tuck lever" }] },
      { caller: STAFF },
    );
    await expect(
      h.runTool("levelPick", { personId: "per_a", progressionId, level: 1 }, { caller: STAFF }),
    ).rejects.toThrow(/coach's to set/);
  });
});
