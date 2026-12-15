// The sandbox's conformance suite on the local sandbox (stage 69 step 2, criterion 2): the same
// results as were recorded on Worker Loader (conformance/expected.json), but for what the
// amendment of 2026-12-15 changed on purpose.
import { env } from "@composable-os/db/testing/env";
import { describe, expect, it } from "vitest";
import expected from "./conformance/expected.json" with { type: "json" };
import { AMENDED, runConformance } from "./conformance/suite.ts";

describe("the sandbox's conformance suite", () => {
  it("gives the results recorded on Worker Loader", async () => {
    const results = await runConformance(env.SANDBOX as never, `local-${Date.now()}`);
    expect(results).toEqual({ ...expected.results, ...AMENDED });
  }, 120_000);
});
