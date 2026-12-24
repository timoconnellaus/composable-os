import { expect } from "vitest";
import { first, get, type Journey, list } from "./journey.ts";

/** A board is made, someone goes on it, and their card moves along. */
export const pipelines: Journey = async ({ admin }) => {
  await admin.call("x.pipelines.pipelineSave", {
    name: "Journey board",
    steps: [{ name: "Asked" }, { name: "Visited" }],
    ends: [
      { name: "Said yes", type: "won" },
      { name: "Said no", type: "lost" },
    ],
  });
  const board = first(
    (await list(admin, "pipelines.pipeline")).filter((p) => p.title === "Journey board"),
    "the board",
  );
  const step = async (name: string) =>
    first(
      (await list(admin, "pipelines.step")).filter(
        (s) => s.title === name && s.values.pipeline === board.id,
      ),
      name,
    ).id;
  const { cardId } = await admin.call<{ cardId: string }>("x.pipelines.cardAdd", {
    person: { firstName: "Pip", lastName: "Journey", email: "pip@journey.test" },
    pipelineId: board.id,
    stepId: await step("Asked"),
  });
  const visited = await step("Visited");
  await admin.call("x.pipelines.cardMove", { cardId, stepId: visited });
  expect((await get(admin, "pipelines.card", cardId)).values.step).toBe(visited);
};
