import { expect } from "vitest";
import { get, type Journey, person } from "./journey.ts";

/** Someone the business knows moves to a later stage. */
export const lifecycle: Journey = async ({ admin }) => {
  const id = await person(admin, "Lucia");
  const values = { "lifecycle.lifecycleStage": "lead" };
  await admin.call("record.update", { object: "person", id, values });
  expect((await get(admin, "person", id)).values).toMatchObject(values);
};
