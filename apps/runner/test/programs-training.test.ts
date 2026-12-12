// Stage 93 step 1 in the real host (ADR 1270): an exercise's training type, second type and body
// areas. The host refuses a second type equal to the main one on every write (`differ`), whatever
// writes it; the bank's bulk upsert makes and changes exercises and, run twice, changes nothing.
import type { ActingUser } from "@composable-os/core";
import { beforeAll, describe, expect, it } from "vitest";
import { createAdmin } from "./helpers.ts";
import { create, EXERCISE, installPrograms, refusal, run, staff } from "./programs-fixture.ts";

let admin: ActingUser;

beforeAll(async () => {
  admin = await createAdmin();
  await installPrograms(admin);
}, 120_000);

describe("an exercise's training type", () => {
  it("is refused as its own second type, made or changed", async () => {
    const made = await refusal(
      run(
        "record.create",
        {
          object: EXERCISE,
          values: { name: "Planche lean", measure: "hold", type: "skill", secondType: "skill" },
        },
        staff(admin),
      ),
    );
    expect(made.code).toBe("invalid_input");
    expect(made.message).toContain("Second type");
    const id = await create(admin, EXERCISE, {
      name: "Planche lean",
      measure: "hold",
      type: "skill",
      secondType: "stability",
      area: ["push", "core"],
      joints: ["wrists", "shoulders"],
    });
    const changed = await refusal(
      run("record.update", { object: EXERCISE, id, values: { type: "stability" } }, staff(admin)),
    );
    expect(changed.code).toBe("invalid_input");
    const kept = await run<{ values: Record<string, unknown> }>(
      "record.get",
      { object: EXERCISE, id },
      staff(admin),
    );
    expect(kept.values).toMatchObject({
      type: "skill",
      secondType: "stability",
      area: ["push", "core"],
      joints: ["wrists", "shoulders"],
    });
  });
});

describe("exercisesUpsert", () => {
  it("makes and changes by name, and run twice changes nothing", async () => {
    await create(admin, EXERCISE, { name: "Goblet squat", measure: "weight_reps" });
    const input = {
      exercises: [
        { name: "goblet SQUAT", type: "strength", area: ["legs"] },
        { name: "Couch stretch", type: "mobility", area: ["legs"], joints: ["hips"] },
      ],
    };
    type Out = { exercises: { id: string | null; outcome: string }[] };
    const dry = await run<Out>(
      "x.programs.exercisesUpsert",
      { ...input, dryRun: true },
      staff(admin),
    );
    expect(dry.exercises.map((e) => e.outcome)).toEqual(["changed", "made"]);
    const first = await run<Out>("x.programs.exercisesUpsert", input, staff(admin));
    expect(first.exercises.map((e) => e.outcome)).toEqual(["changed", "made"]);
    const stretch = await run<{ values: Record<string, unknown> }>(
      "record.get",
      { object: EXERCISE, id: first.exercises[1]?.id },
      staff(admin),
    );
    expect(stretch.values).toMatchObject({ type: "mobility", measure: "hold", joints: ["hips"] });
    const again = await run<Out>("x.programs.exercisesUpsert", input, staff(admin));
    expect(again.exercises.map((e) => e.outcome)).toEqual(["unchanged", "unchanged"]);
  });
});
