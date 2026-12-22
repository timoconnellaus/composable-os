// The bug review of 22 December 2026, second part: this test failed before its fix.
import { createTestHost } from "@composable-os/sdk/testing";
import { describe, expect, it } from "vitest";
import courses from "../index.ts";

const KNOWN = { knownObjects: ["programs.program", "programs.assignment", "programs.session"] };

describe("draft: the brief's own number of parts", () => {
  it('makes two parts for "in 2 parts" when the model reads no number', async () => {
    const host = createTestHost(courses, {
      validate: KNOWN,
      records: { "courses.course": [], "programs.program": [] },
      operations: {
        "media.list": () => ({
          items: Array.from({ length: 6 }, (_, i) => ({
            object: "media",
            id: `med_${i + 1}`,
            values: { name: `wrists ${i + 1}.mp4`, kind: "video", state: "ready" },
          })),
          nextCursor: null,
        }),
      },
    });
    // The test host's model answers nothing for the question, as one that cannot tell does.
    const out = await host.runTool<{ sections: number; lessons: number }>(
      "draft",
      { brief: "A wrists course in 2 parts" },
      { caller: { kind: "staff", userId: "usr_admin", name: "Sam" } },
    );
    expect(out).toMatchObject({ sections: 2, lessons: 6 });
  });
});
