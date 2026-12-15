// A fleet's release from a private repository (stage 92 Part C, decision 10, acceptance criterion
// 16): `cos fleet install` and `upgrade` with --checksums-only take a release that carries no build
// attestation, downloaded with the repository's token and checked against SHA256SUMS alone, only
// inside that repository's own run; a release of another repository is refused, and so is a
// changed file.
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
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

async function keys(world: World): Promise<string> {
  const path = join(mkdtempSync(join(tmpdir(), "s92-3-keys-")), "live.json");
  expect((await runIn(world, "fleet", "keys", "--env", "live", "--out", path)).code).toBe(0);
  return path;
}

const install = (world: World, keysPath: string, ...more: string[]) =>
  runIn(
    world,
    ...[
      "fleet",
      "install",
      "--cloudflare",
      "--env",
      "live",
      "--keys-file",
      keysPath,
      "--version",
      "1.0.0",
    ],
    ...["--callback-hostname", "callback.fleet.example", "--domain", "fleet.example"],
    ...more,
  );

describe("--checksums-only (a private repository's fleet release)", () => {
  it("installs and upgrades a fleet from releases with no attestation, checked by SHA256SUMS", async () => {
    const world = await privateWorld();
    try {
      for (const version of ["1.0.0", "1.1.0"]) {
        await world.github.publish(
          await buildFixtureRelease({ version, fleet: true, clientGatekeepers: true }),
          { attest: false },
        );
      }
      const keysPath = await keys(world);
      // Without the flag the release cannot be verified: it has no attestation (and a private
      // repository's browser addresses answer nothing).
      const refused = await install(world, keysPath);
      expect(refused.code, refused.output).toBe(1);
      expect(world.cf.scripts.size).toBe(0);

      // The refused run's other download may still be landing.
      await new Promise((resolve) => setTimeout(resolve, 200));
      world.githubCalls.length = 0;
      const installed = await install(world, keysPath, "--checksums-only");
      expect(installed.code, installed.output).toBe(0);
      expect(installed.output).toContain("--checksums-only: no build attestation is checked");
      expect(installed.output).not.toContain(TOKEN);
      expect(world.cf.scripts.has("demo-app")).toBe(true);
      // Every call to the private repository carried its token.
      expect(world.githubCalls.filter((c) => c.authorization !== `Bearer ${TOKEN}`)).toEqual([]);
      expect(world.githubCalls.some((c) => c.path.includes("/attestations/"))).toBe(false);

      const upgraded = await runIn(
        world,
        ...[
          "fleet",
          "upgrade",
          "--cloudflare",
          "--env",
          "live",
          "--keys-file",
          keysPath,
          "--version",
          "1.1.0",
        ],
        ...["--yes", "--backup-taken", "--skip-staging", "--checksums-only"],
      );
      expect(upgraded.code, upgraded.output).toBe(0);
      expect(world.cf.liveBinding("demo-app", "COS_RELEASE_VERSION")?.text).toBe("1.1.0");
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
      const keysPath = await keys(world);
      for (const env of [{ GITHUB_REPOSITORY: "someone/else" }, { GITHUB_REPOSITORY: undefined }]) {
        world.env = { ...world.env, ...env };
        const { code, output } = await install(world, keysPath, "--checksums-only");
        expect(code, output).toBe(1);
        expect(output).toContain("--checksums-only takes a release only from the repository");
        expect(world.cf.scripts.size).toBe(0);
      }
      world.env = { ...world.env, GITHUB_REPOSITORY: "example/demo" };
      const both = await install(world, keysPath, "--checksums-only", "--require-gh");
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
      const { code, output } = await install(world, await keys(world), "--checksums-only");
      expect(code, output).toBe(1);
      expect(output).toContain("the bundle was changed after it was built");
      expect(world.cf.scripts.size).toBe(0);
    } finally {
      world.server.close();
    }
  });
});
