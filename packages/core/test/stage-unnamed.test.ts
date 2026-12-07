// COS-62, example 8: a stage record with a blank title shows as "Unnamed stage" wherever the stage
// behaviour words it (its refusals, the move's name), never its row id. A named stage is unchanged.
import { beforeAll, describe, expect, it } from "vitest";
import { type ActingUser, invokeByName } from "../src/index.ts";
import { extId, manifest, reconcile } from "./extension-helpers.ts";
import { context, createUser, unique } from "./helpers.ts";

const ext = extId("su");
const JOB = `${ext}.job`;
const STEP = `${ext}.step`;

let admin: ActingUser;

async function refusalOf(promise: Promise<unknown>) {
  const error = (await promise.then(
    () => null,
    (e: unknown) => e,
  )) as { message?: string; details?: { stage?: { id: string; title: string } } } | null;
  expect(error, "the write should be refused").not.toBeNull();
  return error;
}

async function step(name: string | null, position: number): Promise<string> {
  return (
    (await invokeByName(
      "record.create",
      { object: STEP, values: { name, position, type: "open", needs: ["summary"] } },
      context(admin),
    )) as { id: string }
  ).id;
}

beforeAll(async () => {
  admin = await createUser("admin");
  await reconcile(
    manifest(ext, {
      objects: {
        step: {
          label: "Step",
          plural: "Steps",
          titleField: "name",
          navigation: "settings",
          fields: {
            name: { type: "text", label: "Name" },
            type: {
              type: "select",
              label: "Type",
              options: [
                { value: "open", label: "Open" },
                { value: "won", label: "Won" },
                { value: "lost", label: "Lost" },
              ],
            },
            position: { type: "number", label: "Position" },
            needs: {
              type: "multiSelect",
              label: "Needs",
              options: [{ value: "summary", label: "Summary" }],
            },
          },
        },
        job: {
          label: "Job",
          plural: "Jobs",
          titleField: "name",
          fields: {
            name: { type: "text", label: "Name", required: true },
            step: { type: "relation", label: "Step", to: STEP },
            summary: { type: "text", label: "Summary" },
          },
          stages: {
            field: "step",
            stage: { type: "type", order: "position", requiredFields: "needs" },
          },
        },
      },
    } as never),
  );
});

describe("a stage with no name (COS-62)", () => {
  it("shows as 'Unnamed stage', never its id", async () => {
    const id = await step(null, 1);
    const error = await refusalOf(
      invokeByName(
        "record.create",
        { object: JOB, values: { name: unique("Job"), step: id } },
        context(admin),
      ),
    );
    expect(error?.details?.stage).toMatchObject({ id, title: "Unnamed stage" });
    expect(error?.message).toContain("Unnamed stage");
    expect(error?.message).not.toContain(id);
  });

  it("treats a blank name like none", async () => {
    const id = await step("   ", 2);
    const error = await refusalOf(
      invokeByName(
        "record.create",
        { object: JOB, values: { name: unique("Job"), step: id } },
        context(admin),
      ),
    );
    expect(error?.details?.stage?.title).toBe("Unnamed stage");
  });

  it("keeps a named stage's name", async () => {
    const id = await step("Quoted", 3);
    const error = await refusalOf(
      invokeByName(
        "record.create",
        { object: JOB, values: { name: unique("Job"), step: id } },
        context(admin),
      ),
    );
    expect(error?.details?.stage?.title).toBe("Quoted");
  });
});
