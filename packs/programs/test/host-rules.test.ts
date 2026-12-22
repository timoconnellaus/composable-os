// The layout's rules the host checks itself (ADR 1340) say what the pack's own checks say: a class
// program's weekday and load (`classProblems`, issue #907) and an empty block at publish
// (`emptyBlocks`). The tools still check first, so a tool never leaves half its work done; this
// holds the two together. The host's refusals are shown in apps/runner/test/document-rules.test.ts.
import { documentRuleFaults, validateDocument } from "@composable-os/sdk";
import { describe, expect, it } from "vitest";
import programs from "../index.ts";
import { classProblems, emptyBlocks, LAYOUT_RULES, LAYOUT_SCHEMA, type Layout } from "../layout.ts";

const sets = [{ kind: "reps" as const, reps: 5, load: 20 }];
const exercise = { exercise: "rec_ex", sets };

/** A weekday on every session and a load in every place a class program's set may be. */
const everywhere: Layout = {
  weeks: [
    {
      sessions: [
        {
          day: 1,
          warmup: { exercises: [exercise] },
          blocks: [
            {
              label: "A",
              items: [
                { kind: "all", label: "A1", exercises: [exercise] },
                {
                  kind: "levels",
                  label: "A2",
                  exercises: [exercise],
                  levels: [
                    { mode: "one", level: 1, exercise },
                    { mode: "together", level: 2, exercises: [exercise, exercise] },
                  ],
                },
                {
                  kind: "progression",
                  label: "A3",
                  progression: "rec_prog",
                  from: 1,
                  to: 1,
                  levels: [{ level: 1, sets }],
                },
              ],
            },
            { label: "B", items: [] },
          ],
        },
      ],
    },
    { sessions: [{ day: 3, blocks: [{ label: "A", items: [] }] }] },
  ],
} as unknown as Layout;

const paths = (faults: { path: (string | number)[] }[]) => faults.map((f) => f.path.join("."));
const classRules = LAYOUT_RULES.filter((r) => r.when?.in.includes("class"));

describe("the layout's host rules (ADR 1340)", () => {
  it("are declared on the program's layout", () => {
    expect(programs.objects?.program?.fields.layout).toMatchObject({ rules: LAYOUT_RULES });
    expect(programs.objects?.phase?.replacedBy).toBe("replacedBy");
  });

  it("find every weekday and load classProblems finds, and no other", () => {
    expect(validateDocument(LAYOUT_SCHEMA, everywhere).ok).toBe(true);
    const host = paths(documentRuleFaults(LAYOUT_SCHEMA, classRules, everywhere)).sort();
    expect(host).toEqual(
      classProblems(everywhere)
        .map((p) => p.path)
        .sort(),
    );
    expect(host).toHaveLength(9);
  });

  it("find at publish every empty block emptyBlocks finds", () => {
    const publish = LAYOUT_RULES.filter((r) => r.on === "publish");
    expect(paths(documentRuleFaults(LAYOUT_SCHEMA, publish, everywhere))).toEqual(
      emptyBlocks(everywhere).map(
        (b) => `weeks.${b.week - 1}.sessions.${b.session - 1}.blocks.${b.block - 1}.items`,
      ),
    );
  });
});
