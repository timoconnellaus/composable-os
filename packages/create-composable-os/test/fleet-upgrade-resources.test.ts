// `cos fleet upgrade` to a release that declares a resource the fleet was installed without: made
// before the upload, recorded in the deployment's state, bound; a second upgrade makes nothing new.
// The upgrade to v0.1.0-beta.25 failed on staging on exactly this ("resource
// D1_ID(composable-draft) was not provisioned"): stage 87 step 2 added a D1 database. A
// single-client deployment's preview database (`DRAFT_DB`) is never made or bound on a fleet.
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { CloudflareClient, type DeploymentState, locateDeployment } from "@composable-os/release";
import { buildFixtureRelease } from "@composable-os/release/testing";
import { describe, expect, it } from "vitest";
import { ACCOUNT, runIn, startWorld, TOKEN, type World } from "./world.ts";

const DATABASES = [
  { binding: "NOTES_DB", name: "demo-notes" },
  { binding: "DRAFT_DB", name: "demo-draft" },
];

async function stateOf(world: World): Promise<DeploymentState> {
  const api = new CloudflareClient({
    token: TOKEN,
    apiBase: world.env.COS_CLOUDFLARE_API as string,
  });
  return (await locateDeployment(api, ACCOUNT, "demo"))?.state as DeploymentState;
}

const d1Names = (world: World) => [...world.cf.d1.values()].map((d) => d.name).sort();

describe("cos fleet upgrade to a release with a new resource (the beta.25 staging upgrade)", () => {
  it("makes it once, records it and binds it; a second upgrade makes nothing; DRAFT_DB is not a fleet's", async () => {
    const world = await startWorld();
    try {
      await world.github.publish(
        await buildFixtureRelease({ version: "1.0.0", fleet: true, clientGatekeepers: true }),
      );
      for (const version of ["1.1.0", "1.2.0"]) {
        await world.github.publish(
          await buildFixtureRelease({
            version,
            fleet: true,
            clientGatekeepers: true,
            databases: DATABASES,
          }),
        );
      }
      const keysPath = join(mkdtempSync(join(tmpdir(), "fleet-resources-keys-")), "live.json");
      expect((await runIn(world, "fleet", "keys", "--env", "live", "--out", keysPath)).code).toBe(
        0,
      );
      const installed = await runIn(
        world,
        ...["fleet", "install", "--env", "live", "--keys-file", keysPath],
        ...["--callback-hostname", "callback.fleet.example", "--domain", "fleet.example"],
        ...["--version", "1.0.0"],
      );
      expect(installed.code, installed.output).toBe(0);
      const before = d1Names(world);
      expect(before).not.toContain("demo-notes");

      const upgrade = (version: string) =>
        runIn(
          world,
          ...["fleet", "upgrade", "--env", "live", "--keys-file", keysPath, "--version", version],
          ...["--yes", "--skip-staging"],
        );
      const first = await upgrade("1.1.0");
      expect(first.code, first.output).toBe(0);
      expect(first.output).toContain("D1 demo-notes: created");
      // The new database, once; the preview copy's is a single-client deployment's only.
      expect(d1Names(world)).toEqual([...before, "demo-notes"].sort());
      const state = await stateOf(world);
      expect(state.version).toBe("1.1.0");
      const notesId = state.resources["D1_ID(demo-notes)"];
      expect(notesId).toBeTruthy();
      expect(state.resources["D1_ID(demo-draft)"]).toBeUndefined();
      for (const worker of ["demo-app", "demo-runner"]) {
        expect(world.cf.liveBinding(worker, "NOTES_DB")).toMatchObject({ database_id: notesId });
        expect(world.cf.liveBinding(worker, "DRAFT_DB")).toBeUndefined();
      }

      const second = await upgrade("1.2.0");
      expect(second.code, second.output).toBe(0);
      expect(second.output).not.toMatch(/D1 demo-notes/);
      expect(d1Names(world)).toEqual([...before, "demo-notes"].sort());
      const after = await stateOf(world);
      expect(after.version).toBe("1.2.0");
      expect(after.resources).toEqual(state.resources);
      expect(world.cf.liveBinding("demo-app", "NOTES_DB")).toMatchObject({ database_id: notesId });
    } finally {
      world.server.close();
    }
  });
});
