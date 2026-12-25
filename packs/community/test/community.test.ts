import { createTestHost } from "@composable-os/sdk/testing";
import { expect, it } from "vitest";
import extension from "../index.ts";

it("passes the contract checks", () => {
  expect(createTestHost(extension).issues).toEqual([]);
});
