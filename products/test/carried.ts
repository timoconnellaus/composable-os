// The catalog of every pack the release carries: each pack in the repository (`releasePacks`
// reads the same folders), loaded and read as the host reads it (`toManifest`), and core's
// operations as its registry has them, and the demo datasets. Core and the demo data are imported
// by path (as the packs are), not as dependencies: core depends on this package.
import { existsSync, readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { repositoryPackIds } from "@composable-os/product/packs";
import { type Extension, toManifest } from "@composable-os/sdk";
import { type CarriedOperation, type Catalog, catalogOf } from "../src/index.ts";

const root = join(dirname(fileURLToPath(import.meta.url)), "../..");

export async function carriedCatalog(): Promise<Catalog> {
  const ids = repositoryPackIds(root);
  const manifests = [];
  for (const id of ids) {
    const extension = (await import(join(root, "packs", id, "index.ts"))).default as Extension;
    manifests.push(toManifest(extension));
  }
  return catalogOf(manifests, await carriedOperations(), await carriedDemos(), scenarioFiles());
}

/** Each product folder's scenarios (`products/<id>/scenarios/*.test.ts`), by product id. */
export function scenarioFiles(): Record<string, string[]> {
  const products = join(root, "products");
  const out: Record<string, string[]> = {};
  for (const id of readdirSync(products)) {
    const dir = join(products, id, "scenarios");
    if (!existsSync(dir)) continue;
    out[id] = readdirSync(dir)
      .filter((f) => f.endsWith(".test.ts"))
      .sort();
  }
  return out;
}

/** The demo datasets the release carries, with the setup keys each names (stage 91 Part G). */
export async function carriedDemos(): Promise<Record<string, string[]>> {
  const demos = await import(join(root, "packages/demo-data/src/index.ts"));
  return (demos.demoSetupKeys as () => Record<string, string[]>)();
}

/** Core's operations, as `coreRegistry.list()` gives them. */
export async function carriedOperations(): Promise<CarriedOperation[]> {
  const core = await import(join(root, "packages/core/src/index.ts"));
  return (core.coreRegistry as { list(): CarriedOperation[] }).list();
}
