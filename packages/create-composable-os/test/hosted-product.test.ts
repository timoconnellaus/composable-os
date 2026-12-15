// A host of many clients installed as the hosted product (stage 66, the owner's decision of
// 2026-11-27): `cos fleet install --host composable` from a published, attested release that
// carries the hosted product's bundle beside the default product's, against the fake Cloudflare
// API. A single-client install from such a release creates exactly what it did from a release of
// the default product alone.
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { FLEET_HOST, hosts as repositoryProducts } from "@composable-os/hosts";
import type { HostDefinition } from "@composable-os/product";
import { releasedProducts } from "@composable-os/products/built";
import {
  buildFixtureRelease,
  FIXTURE_PRODUCT_DEFINITION as DEMO,
  type FixtureRelease,
} from "@composable-os/release/testing";
import { describe, expect, it } from "vitest";
import { FLEET_CONNECTION_STRING, runIn, startWorld, type World } from "./world.ts";

// The repository's hosted product, its releases read from the fake GitHub's repository.
const HOSTED: HostDefinition = {
  ...(repositoryProducts[FLEET_HOST] as HostDefinition),
  updateRepository: "example/demo",
};
// The fixture's demo stands in for the CRM, the default product.
const PRODUCTS = { all: { [DEMO.id]: DEMO, [HOSTED.id]: HOSTED }, default: DEMO.id };

/**
 * One tag, v1.0.0, carrying the default product's release and, unless `alone`, the hosted one's,
 * listed first, so nothing that takes a release's first bundle could pass.
 */
async function publish(world: World, demo: FixtureRelease, alone = false) {
  const releases = alone
    ? [demo]
    : [
        await buildFixtureRelease({
          version: "1.0.0",
          fleet: true,
          clientGatekeepers: true,
          product: HOSTED,
          // Its kit's catalogue: what a new client's product and additions are checked against.
          client: {
            "packs.json": JSON.stringify(["deals", "leads", "lifecycle", "memberships", "offers"]),
            "contract/roles.json": JSON.stringify({ requires: { offers: ["memberships"] } }),
            // The products it carries, whole (stage 92 Part B): what `--product` names.
            "products.json": JSON.stringify(releasedProducts()),
          },
        }),
        demo,
      ];
  await world.github.publishProducts(releases);
}

/** Every name the fake account holds, by kind. */
function made(world: World) {
  return {
    scripts: [...world.cf.scripts.keys()].sort(),
    hyperdrive: [...world.cf.hyperdrive.values()].map((h) => h.name).sort(),
    r2: [...world.cf.r2].sort(),
    queues: [...world.cf.queues.values()].map((q) => q.name).sort(),
    kv: [...world.cf.kv.values()].sort(),
    vectorize: [...world.cf.vectorize.keys()].sort(),
    workflows: [...world.cf.workflows.keys()].sort(),
  };
}

describe("cos fleet install --host composable", () => {
  it("refuses a product file that names the hosted product: --host-file takes a throwaway one only", async () => {
    const world = await startWorld();
    world.products = PRODUCTS;
    try {
      const { writeFileSync } = await import("node:fs");
      const file = join(mkdtempSync(join(tmpdir(), "hosted-file-")), "product.json");
      writeFileSync(file, JSON.stringify(HOSTED));
      const refused = await runIn(world, "client", "list", "--env", "live", "--host-file", file);
      expect(refused.code).toBe(1);
      expect(refused.output).toContain("only a throwaway product is taken from a file");
    } finally {
      world.server.close();
    }
  });
});

describe("a single-client install from a release that also carries the hosted product", () => {
  it("creates exactly what it creates from a release of the default product alone", async () => {
    const demo = await buildFixtureRelease({ version: "1.0.0", clientGatekeepers: true });
    const snapshot = async (alone: boolean) => {
      const world = await startWorld();
      world.products = PRODUCTS;
      try {
        await publish(world, demo, alone);
        const { code, output } = await runIn(world, "install", "--yes", "--ai", "off");
        expect(code, output).toBe(0);
        const scripts = [...world.cf.scripts.values()].map((s) => ({
          name: s.name,
          migrationTag: s.migrationTag,
          sources: s.versions.at(-1)?.sources,
          // Generated secrets differ from run to run; which are set does not.
          bindings: s.bindings.map((b) =>
            b.type === "secret_text" ? { ...b, text: "<secret>" } : b,
          ),
          secrets: [...s.secrets.keys()].sort(),
          schedules: s.schedules,
        }));
        return { made: made(world), scripts };
      } finally {
        world.server.close();
      }
    };
    const alone = await snapshot(true);
    const both = await snapshot(false);
    expect(alone.made.scripts).toContain("demo-app");
    expect(both).toEqual(alone);
  });
});

describe("a command for another product than the deployment runs (review of #553)", () => {
  /** Releases 1.0.0 and 1.1.0, each carrying the default product's and the hosted one's. */
  async function twoReleases(world: World) {
    for (const version of ["1.0.0", "1.1.0"]) {
      await world.github.publishProducts([
        await buildFixtureRelease({ version, fleet: true, clientGatekeepers: true }),
        await buildFixtureRelease({
          version,
          fleet: true,
          clientGatekeepers: true,
          product: HOSTED,
        }),
      ]);
    }
  }
  /** The deployment database: the fleet's (`composable`) or the single host's (`demo`). */
  const databaseOf = (world: World, name: string) =>
    world.database(name === "demo" ? undefined : FLEET_CONNECTION_STRING);
  const stateOf = async (world: World, name = "demo") =>
    structuredClone(databaseOf(world, name)?.state) as unknown as Record<string, unknown>;
  const setState = async (world: World, state: Record<string, unknown>, name = "demo") => {
    const db = databaseOf(world, name);
    if (!db) throw new Error(`no database ${name}`);
    db.state = structuredClone(state) as unknown as typeof db.state;
  };
  const footprint = (world: World) => ({
    ...made(world),
    writes: world.cf.calls.filter((c) => c.method !== "GET" && !c.path.endsWith("/query")).length,
  });

  it("refuses upgrade, rollback and uninstall with --database before anything is made or deleted, for a state that records its product and for one that predates it", async () => {
    const world = await startWorld();
    world.products = PRODUCTS;
    try {
      await twoReleases(world);
      const install = await runIn(world, "install", "--yes", "--version", "1.0.0", "--ai", "off");
      expect(install.code, install.output).toBe(0);
      expect((await stateOf(world)).product).toBe(DEMO.id);
      const wrong = ["--host", HOSTED.id, "--database", "demo"];
      const check = async () => {
        const before = footprint(world);
        for (const argv of [
          ["upgrade", "--yes", "--backup-taken", "--version", "1.1.0", ...wrong],
          ["rollback", "--yes", ...wrong],
          ["uninstall", "--yes", ...wrong],
          ["install", "--yes", "--version", "1.0.0", ...wrong],
        ]) {
          const refused = await runIn(world, ...argv);
          expect(refused.code, argv.join(" ")).toBe(1);
          expect(refused.output).toContain("This deployment runs demo, not composable");
        }
        expect(footprint(world)).toEqual(before);
        expect(footprint(world).scripts.some((n) => n.startsWith("composable"))).toBe(false);
      };
      await check();
      // A state written before the product was recorded is the default product's.
      const { product: _product, ...legacy } = await stateOf(world);
      await setState(world, legacy);
      await check();
      // It gains the field at its next upgrade.
      const upgrade = await runIn(
        world,
        "upgrade",
        "--yes",
        "--backup-taken",
        "--version",
        "1.1.0",
      );
      expect(upgrade.code, upgrade.output).toBe(0);
      expect((await stateOf(world)).product).toBe(DEMO.id);
    } finally {
      world.server.close();
    }
  });

  it("reads a deployment in a database no product is named for as the default product's (re-review of #553)", async () => {
    const { productOfDatabase } = await import("../src/main.ts");
    expect(productOfDatabase("composable", HOSTED, { products: PRODUCTS })).toBe(HOSTED.id);
    expect(productOfDatabase("composable-staging", DEMO, { products: PRODUCTS })).toBe(HOSTED.id);
    expect(productOfDatabase("demo", HOSTED, { products: PRODUCTS })).toBe(DEMO.id);
    expect(productOfDatabase("gym", HOSTED, { products: PRODUCTS })).toBe(DEMO.id);
  });
});
