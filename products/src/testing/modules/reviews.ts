import { expect } from "vitest";
import { type Journey, list, person } from "./journey.ts";

/** A customer is asked for a review, and nothing is shown until they leave one. */
export const reviews: Journey = async ({ admin }) => {
  const id = await person(admin, "Rhea");
  await admin.call("x.reviews.ask", { personIds: [id] });
  const asks = await list(admin, "reviews.ask");
  expect(asks.map((a) => a.values.person)).toContain(id);
  expect(await admin.call("x.reviews.list", {})).toMatchObject({ reviews: [] });
};
