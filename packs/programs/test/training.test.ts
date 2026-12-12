// Stage 93 step 1 (ADR 1270): training types and body areas are fixed keys with labels from the
// words, a type carries its behaviour, the old theme only suggests a type, and the bank's bulk
// upsert matches by id or exact name, refuses a second type equal to the main one and changes
// nothing when run twice. The host's own refusal (`differ`) is apps/runner/test/programs-training.test.ts.
import { createTestHost } from "@composable-os/sdk/testing";
import { describe, expect, it } from "vitest";
import { newSet } from "../client/index.ts";
import programs from "../index.ts";
import { WORDS } from "../messages/en.ts";
import {
  BODY_AREAS,
  defaultMeasure,
  defaultRest,
  suggestedType,
  TRAINING_TYPES,
  TRAINING_WORDS,
  TYPE_BEHAVIOUR,
  typeLabel,
  typeOptions,
} from "../training.ts";

const STAFF = { kind: "staff", userId: "usr_coach", name: "Coach Sam" } as const;
const BOOKINGS = { knownObjects: ["bookings.classtype"] };

function host() {
  return createTestHost(programs, {
    validate: BOOKINGS,
    records: {
      "programs.exercise": [
        { id: "rec_pike", name: "Pike compression", measure: "reps", theme: "handstands" },
        { id: "rec_row1", name: "Ring row", measure: "weight_reps" },
        { id: "rec_row2", name: "ring  row", measure: "weight_reps" },
      ],
    },
  });
}

describe("the fixed lists", () => {
  it("are ten types and five body areas, each type with its behaviour", () => {
    expect(TRAINING_TYPES).toHaveLength(10);
    expect(BODY_AREAS).toEqual(["push", "pull", "legs", "core", "fullBody"]);
    for (const type of TRAINING_TYPES) expect(TYPE_BEHAVIOUR[type]).toBeDefined();
    // Recovery is counted in totals and never drawn on a radar; Mobility has no intensity line.
    expect(TYPE_BEHAVIOUR.recovery.radar).toBe(false);
    expect(TYPE_BEHAVIOUR.mobility.intensity).toBe(false);
    expect(defaultMeasure("strength")).toBe("weight_reps");
    expect(defaultMeasure("skill")).toBe("hold");
    expect(defaultMeasure(null)).toBe("reps");
    expect(defaultRest("strength")).toBe(180);
    expect(defaultRest(undefined)).toBe(90);
  });

  it("are declared on the exercise with the keys fixed and the labels from the words", () => {
    const fields = host().manifest.objects.exercise?.fields;
    expect(fields?.type?.options?.map((o) => o.value)).toEqual([...TRAINING_TYPES]);
    expect(fields?.type?.editableOptions).toBeUndefined();
    expect(fields?.area?.options?.map((o) => o.value)).toEqual([...BODY_AREAS]);
    expect(fields?.type?.options?.find((o) => o.value === "stability")?.label).toBe(
      "Stability and balance",
    );
    // The old editable list moved across under its new name, values unchanged (decision 15).
    expect(fields?.joints?.renamedFrom).toBe("bodyAreas");
    expect(fields?.joints?.editableOptions).toBe(true);
    expect(host().manifest.objects.exercise?.differ).toEqual([["type", "secondType"]]);
  });

  it("has the same words as the pack's message file", () => {
    for (const [key, words] of Object.entries(TRAINING_WORDS)) expect(WORDS[key], key).toBe(words);
  });

  it("a label renamed in a product's words changes no key", () => {
    const renamed = { ...WORDS, "gym.programs.type.muscle": "Hypertrophy" };
    expect(typeLabel("muscle", renamed)).toBe("Hypertrophy");
    const options = typeOptions(renamed);
    expect(options.map((o) => o.value)).toEqual([...TRAINING_TYPES]);
    expect(options.find((o) => o.value === "muscle")?.label).toBe("Hypertrophy");
    expect(typeLabel("muscle")).toBe("Muscle");
  });

  it("the old theme only suggests a type", () => {
    expect(suggestedType("handstands")).toBe("skill");
    expect(suggestedType("strength")).toBe("strength");
    expect(suggestedType("conditioning")).toBe("conditioning");
    expect(suggestedType("balance")).toBeNull();
    expect(suggestedType(null)).toBeNull();
  });

  it("a new set takes the rest its exercise's type suggests", () => {
    expect(newSet({ measure: "weight_reps", type: "strength" })).toEqual({
      kind: "reps",
      reps: 8,
      rest: 180,
    });
    expect(newSet({ measure: "hold", type: "mobility" })).toEqual({
      kind: "hold",
      seconds: 20,
      rest: 30,
    });
    expect(newSet("time")).toEqual({ kind: "time", seconds: 30 });
  });
});

describe("exercisesUpsert", () => {
  it("makes, changes and leaves alone by id or exact name, and changes nothing when run twice", async () => {
    const h = host();
    const input = {
      exercises: [
        { name: "PIKE compression", type: "skill", secondType: "mobility", area: ["core"] },
        { name: "Back squat", type: "strength", area: ["legs"] },
      ],
    };
    const first = await h.runTool<{ exercises: { name: string; outcome: string; id: string }[] }>(
      "exercisesUpsert",
      input,
      { caller: STAFF },
    );
    expect(first.exercises.map((e) => e.outcome)).toEqual(["changed", "made"]);
    const made = h.records.get("programs.exercise")?.get(first.exercises[1]?.id as string);
    // A new one is measured as its type is.
    expect(made).toMatchObject({ name: "Back squat", type: "strength", measure: "weight_reps" });
    expect(h.records.get("programs.exercise")?.get("rec_pike")).toMatchObject({
      type: "skill",
      secondType: "mobility",
      area: ["core"],
      theme: "handstands",
    });
    const again = await h.runTool<{ exercises: { outcome: string }[] }>("exercisesUpsert", input, {
      caller: STAFF,
    });
    expect(again.exercises.map((e) => e.outcome)).toEqual(["unchanged", "unchanged"]);
  });

  it("a dry run writes nothing; a name the bank has twice is a problem, never guessed", async () => {
    const h = host();
    const out = await h.runTool<{ exercises: { outcome: string; problem?: string }[] }>(
      "exercisesUpsert",
      {
        exercises: [
          { name: "Ring row", type: "strength" },
          { name: "Bird dog", type: "stability" },
        ],
        dryRun: true,
      },
      { caller: STAFF },
    );
    expect(out.exercises[0]).toMatchObject({ outcome: "problem" });
    expect(out.exercises[0]?.problem).toContain("2 exercises");
    expect(out.exercises[1]).toMatchObject({ outcome: "made" });
    expect(h.records.get("programs.exercise")?.size).toBe(3);
  });

  it("refuses a second type equal to the main one", async () => {
    const h = host();
    await expect(
      h.runTool(
        "exercisesUpsert",
        { exercises: [{ name: "Pike compression", type: "skill", secondType: "skill" }] },
        { caller: STAFF },
      ),
    ).rejects.toThrow(/invalid input/i);
    // Given only the second, against a stored main type that is the same.
    h.records.get("programs.exercise")?.set("rec_pike", {
      id: "rec_pike",
      name: "Pike compression",
      measure: "reps",
      type: "skill",
    });
    const out = await h.runTool<{ exercises: { outcome: string }[] }>(
      "exercisesUpsert",
      { exercises: [{ id: "rec_pike", name: "Pike compression", secondType: "skill" }] },
      { caller: STAFF },
    );
    expect(out.exercises[0]?.outcome).toBe("problem");
  });

  it("is staff's and the coach role's, through programs:bank", () => {
    const m = host().manifest;
    expect(m.tools.exercisesUpsert?.permission).toBe("programs:bank");
    expect(m.tools.exercisesUpsert?.risk).toBe("bulk-write");
    expect(m.roles?.staffmember?.permissions).toContain("programs:bank");
  });
});
