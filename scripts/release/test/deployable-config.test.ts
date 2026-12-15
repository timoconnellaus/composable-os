// What the release's Workers are. The app and the runner are not released Workers since stage 68
// (ADR 1310): they run on Node and stage 70 deploys them on AWS. Nor the checks since stage 69
// step 8: they are a Lambda function built from the checks image. What is left are the
// gatekeepers, whose configs are vendored (UPSTREAMS.md).
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { readDeployablePackages } from "../manifest-lib.ts";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "../../..");
const packages = readDeployablePackages(ROOT);

describe("the release's Workers", () => {
  it("are neither the app, the runner nor the checks", () => {
    const dirs = packages.map((p) => p.dir);
    expect(dirs).not.toContain("apps/app");
    expect(dirs).not.toContain("apps/runner");
    expect(dirs).not.toContain("apps/checks");
  });

  it("are the gatekeepers", () => {
    expect(packages.length).toBeGreaterThan(0);
    for (const pkg of packages) expect(pkg.dir).toMatch(/^packages\/gatekeeper-/);
  });
});
