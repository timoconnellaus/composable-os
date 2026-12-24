import { expect } from "vitest";
import { dateOf, type Journey } from "./journey.ts";

/** The owner sets the opening checks, and whoever opens ticks them off. */
export const dailychecks: Journey = async ({ admin, staff }) => {
  const checklist = await admin.call<{ id: string }>("checklist.save", {
    name: "Opening up",
    steps: [{ text: "Lights on" }],
    schedule: { days: [1, 2, 3, 4, 5, 6, 7], dueBy: null, who: { kind: "staff" } },
  });
  const date = dateOf(new Date());
  const today = await staff.call("x.dailychecks.today");
  expect(JSON.stringify(today)).toContain(checklist.id);
  // Its only step done, the checklist is done.
  const step = { template: checklist.id, date, step: 0, state: "done" };
  await staff.call("x.dailychecks.tick", step);
  const { days } = await admin.call<{ days: unknown[] }>("x.dailychecks.history", {
    from: date,
    to: date,
  });
  expect(days).toContainEqual(
    expect.objectContaining({ template: { id: checklist.id, name: "Opening up" }, state: "done" }),
  );
};
