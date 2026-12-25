import { expect } from "vitest";
import type { Journey } from "./journey.ts";

/** A slide for the screens is made and listed. */
export const signage: Journey = async ({ admin }) => {
  await admin.call("x.signage.slideCreate", {
    title: "Holiday hours",
    html: "<h1>Closed Monday</h1>",
  });
  expect(JSON.stringify(await admin.call("x.signage.slides"))).toContain("Holiday hours");
};
