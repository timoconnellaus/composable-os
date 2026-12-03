// Stage 87 step 4 (ADR 1092): the checks image release.yml pushes is the one a fleet's container
// application pulls. push-checks-image.ts names it for the fleet's host; manifest-lib writes the
// same name, tagged with the version, into cos-checks' entry when release.yml pushed it, and no
// image when it did not; and cos-checks is a fleet Worker, so a single-client deployment never
// deploys it.
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { FLEET_HOST, hosts } from "@composable-os/hosts";
import { deployedName, type HostDefinition } from "@composable-os/product";
import { describe, expect, it } from "vitest";
import {
  containerEntries,
  type DeployablePackage,
  readDeployablePackages,
} from "../manifest-lib.ts";
import { checksImageName } from "../push-checks-image.ts";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "../../..");
const checks = readDeployablePackages(ROOT).find(
  (p) => p.dir === "apps/checks",
) as DeployablePackage;

describe("the checks image", () => {
  it("is released, as a fleet Worker", () => {
    expect(checks).toBeTruthy();
    expect(checks.role).toBe("fleet");
  });

  it("is pushed under the name the fleet's manifest pulls, tagged with the version", () => {
    const host = hosts[FLEET_HOST] as HostDefinition;
    const worker = deployedName(host, String(checks.config.name));
    expect(containerEntries(checks.config, worker, "1.2.3", true)).toEqual([
      {
        className: "ChecksContainer",
        image: { name: checksImageName(FLEET_HOST), tag: "1.2.3" },
        instanceType: "standard-1",
        maxInstances: 20,
      },
    ]);
    expect(checksImageName(FLEET_HOST)).toBe("composable-checks");
  });

  it("is not named when it was not pushed: the manifest promises no image a registry lacks", () => {
    const host = hosts[FLEET_HOST] as HostDefinition;
    const worker = deployedName(host, String(checks.config.name));
    expect(containerEntries(checks.config, worker, "1.2.3", false)).toEqual([
      { className: "ChecksContainer", instanceType: "standard-1", maxInstances: 20 },
    ]);
  });
});
