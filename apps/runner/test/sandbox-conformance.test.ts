// The sandbox's conformance suite on the local sandbox (stage 69 step 2, criterion 2): the same
// results as were recorded on Worker Loader (conformance/expected.json), but for what the
// amendment of 2026-12-15 changed on purpose.
import { env } from "@composable-os/db/testing/env";
import { describe, expect, it } from "vitest";
import expected from "../src/conformance/expected.json" with { type: "json" };
import { AMENDED, conformanceItems, runConformance } from "../src/conformance/suite.ts";

describe("the sandbox's conformance suite", () => {
  it("gives the results recorded on Worker Loader", async () => {
    const results = await runConformance(env.SANDBOX as never, `local-${Date.now()}`);
    expect(results).toEqual({ ...expected.results, ...AMENDED });
  }, 120_000);

  it("says per case whether it gave the recorded result, as the boundary check prints it", async () => {
    const items = await conformanceItems(env.SANDBOX as never, `items-${Date.now()}`);
    expect(items.map((i) => i.name)).toEqual(Object.keys(expected.results));
    expect(items.filter((i) => !i.ok)).toEqual([]);
  }, 120_000);
});
