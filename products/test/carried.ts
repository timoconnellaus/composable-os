// The catalog of every pack the release carries: each pack in the repository (`releasePacks`
// reads the same folders), loaded and read as the host reads it (`toManifest`), and core's
// operations as its registry has them. Core depends on this package, so it is imported by path
// (as the packs are), not as a dependency.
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
  return catalogOf(manifests, await carriedOperations());
}

/** Core's operations, as `coreRegistry.list()` gives them. */
export async function carriedOperations(): Promise<CarriedOperation[]> {
  const core = await import(join(root, "packages/core/src/index.ts"));
  return (core.coreRegistry as { list(): CarriedOperation[] }).list();
}
