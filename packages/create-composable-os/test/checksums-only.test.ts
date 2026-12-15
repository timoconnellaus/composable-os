// A fleet's release from a private repository (stage 92 Part C, decision 10, acceptance criterion
// 16): `cos fleet install` and `upgrade` with --checksums-only take a release that carries no build
// attestation, downloaded with the repository's token and checked against SHA256SUMS alone, only
// inside that repository's own run; a release of another repository is refused, and so is a
// changed file. On AWS (stage 70) the release is verified before any AWS call; the fixture release
// carries no host image, so a verified one then stops at "no host image", never reaching AWS.
import { buildFixtureRelease } from "@composable-os/release/testing";
import { describe, expect, it } from "vitest";
import { runIn, startWorld, type World } from "./world.ts";

const TOKEN = "ghs_private_repository_token";

async function privateWorld(): Promise<World> {
  const world = await startWorld();
  world.github.privateToken = TOKEN;
  world.env = { ...world.env, GITHUB_TOKEN: TOKEN, GITHUB_REPOSITORY: "example/demo" };
  return world;
}

const install = (world: World, ...more: string[]) =>
  runIn(
    world,
    ...["fleet", "install", "--env", "live", "--version", "1.0.0"],
    ...["--callback-hostname", "callback.fleet.example", "--domain", "fleet.example"],
    ...more,
  );

describe("--checksums-only (a private repository's fleet release)", () => {
  it("verifies a release with no attestation by SHA256SUMS, with the repository's token", async () => {
    const world = await privateWorld();
    try {
      await world.github.publish(
        await buildFixtureRelease({ version: "1.0.0", fleet: true, clientGatekeepers: true }),
        { attest: false },
      );
      // Without the flag the release cannot be verified: it has no attestation (and a private
      // repository's browser addresses answer nothing).
      const refused = await install(world);
      expect(refused.code, refused.output).toBe(1);
      expect(refused.output).not.toContain("no host image");

      // The refused run's other download may still be landing.
      await new Promise((resolve) => setTimeout(resolve, 200));
      world.githubCalls.length = 0;
      const verified = await install(world, "--checksums-only");
      expect(verified.output).toContain("--checksums-only: no build attestation is checked");
      // Verified, then stopped by the fixture's missing host image, before any AWS call.
      expect(verified.output).toMatch(/no host image/);
      expect(verified.output).not.toContain(TOKEN);
      // Every call to the private repository carried its token.
      expect(world.githubCalls.filter((c) => c.authorization !== `Bearer ${TOKEN}`)).toEqual([]);
      expect(world.githubCalls.some((c) => c.path.includes("/attestations/"))).toBe(false);
    } finally {
      world.server.close();
    }
  });

  it("is refused for a release of another repository than the run's, and outside a run", async () => {
    const world = await privateWorld();
    try {
      await world.github.publish(
        await buildFixtureRelease({ version: "1.0.0", fleet: true, clientGatekeepers: true }),
        { attest: false },
      );
      for (const env of [{ GITHUB_REPOSITORY: "someone/else" }, { GITHUB_REPOSITORY: undefined }]) {
        world.env = { ...world.env, ...env };
        const { code, output } = await install(world, "--checksums-only");
        expect(code, output).toBe(1);
        expect(output).toContain("--checksums-only takes a release only from the repository");
      }
      world.env = { ...world.env, GITHUB_REPOSITORY: "example/demo" };
      const both = await install(world, "--checksums-only", "--require-gh");
      expect(both.code).toBe(1);
      expect(both.output).toContain("--checksums-only and --require-gh");
    } finally {
      world.server.close();
    }
  });

  it("refuses a bundle changed after SHA256SUMS was written", async () => {
    const world = await privateWorld();
    try {
      const release = await buildFixtureRelease({
        version: "1.0.0",
        fleet: true,
        clientGatekeepers: true,
      });
      const changed = new Uint8Array(release.bundle);
      changed[changed.length - 1] = (changed[changed.length - 1] ?? 0) ^ 1;
      await world.github.publish(release, { attest: false, tamper: { bytes: changed } });
      const { code, output } = await install(world, "--checksums-only");
      expect(code, output).toBe(1);
      expect(output).toContain("the bundle was changed after it was built");
    } finally {
      world.server.close();
    }
  });
});
