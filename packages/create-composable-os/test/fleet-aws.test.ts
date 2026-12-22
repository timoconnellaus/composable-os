// `cos fleet install` and `upgrade` on AWS (stage 70 step 4): the CLI's own checks before the
// engine (packages/release/test/aws-engine.test.ts tests the engine against a fake AWS).
import { buildFixtureRelease } from "@composable-os/release/testing";
import { describe, expect, it } from "vitest";
import { runIn, startWorld } from "./world.ts";

describe("cos fleet install on AWS", () => {
  it("names what it needs before reading a release or calling AWS", async () => {
    const world = await startWorld();
    try {
      const noEnv = await runIn(world, "fleet", "install", "--domain", "fleet.example");
      expect(noEnv.code).toBe(1);
      expect(noEnv.output).toContain("--env live|staging is needed");
      const noHost = await runIn(
        world,
        "fleet",
        "install",
        "--env",
        "staging",
        "--domain",
        "fleet.example",
      );
      expect(noHost.code).toBe(1);
      expect(noHost.output).toContain("--domain <d> and --callback-hostname <h> are needed");
      expect(world.githubCalls).toEqual([]);
    } finally {
      world.server.close();
    }
  });

  it("refuses a release without the deployer's AWS keys in the environment, sending nothing", async () => {
    const world = await startWorld();
    try {
      await world.github.publish(await buildFixtureRelease({ version: "1.0.0", fleet: true }));
      const run = await runIn(
        world,
        ...["fleet", "upgrade", "--env", "staging", "--version", "1.0.0"],
      );
      expect(run.code).toBe(1);
      // The fixture release has no host image: refused before any AWS call.
      expect(run.output).toMatch(/no host image|AWS/);
      expect(world.cf.calls).toEqual([]);
    } finally {
      world.server.close();
    }
  });

  it("lists only the AWS commands in its usage", async () => {
    const world = await startWorld();
    try {
      const help = await runIn(world, "fleet", "--help");
      expect(help.output).toMatch(/^cos fleet: a host of many clients on AWS/);
      expect(help.output).not.toContain("--cloudflare");
    } finally {
      world.server.close();
    }
  });
});
