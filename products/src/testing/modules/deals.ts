import { expect } from "vitest";
import { create, first, get, type Journey, list } from "./journey.ts";

/** A sale goes onto the board and is won. */
export const deals: Journey = async ({ staff }) => {
  const deal = await create(staff, "deals.deal", { name: "New fit-out", value: 5000 });
  const won = first(
    (await list(staff, "deals.stage")).filter(
      (s) => s.values.type === "won" && s.values.pipeline === deal.values.pipeline,
    ),
    "a won stage on the deal's board",
  );
  expect(deal.values.status).toBe("open");
  await staff.call("record.update", {
    object: "deals.deal",
    id: deal.id,
    values: { stage: won.id },
  });
  expect((await get(staff, "deals.deal", deal.id)).values.status).toBe("won");
};
