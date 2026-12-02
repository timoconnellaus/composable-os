// The catalog of every pack the release carries: each pack in the repository (`releasePacks`
// reads the same folders), loaded and read as the host reads it (`toManifest`).
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { repositoryPackIds } from "@composable-os/product/packs";
import { type Extension, type ExtensionManifest, toManifest } from "@composable-os/sdk";
import { type Catalog, catalogOf } from "../src/index.ts";

const root = join(dirname(fileURLToPath(import.meta.url)), "../..");

/** Every carried pack's manifest, as the host reads it. */
export async function carriedManifests(): Promise<ExtensionManifest[]> {
  const ids = repositoryPackIds(root);
  const manifests = [];
  for (const id of ids) {
    const extension = (await import(join(root, "packs", id, "index.ts"))).default as Extension;
    manifests.push(toManifest(extension));
  }
  return manifests;
}

export async function carriedCatalog(): Promise<Catalog> {
  return catalogOf(await carriedManifests());
}
