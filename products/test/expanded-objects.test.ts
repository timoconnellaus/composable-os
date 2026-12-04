// The expanded-objects snapshot (stage 89, ADR 1140 decision 4): every shipped pack object as the
// host reads it (`toManifest`), after any archetype it took is spread, committed in
// `products/test/__snapshots__/expanded-objects.json`. An archetype has no versions, so a change to
// one shows here, object by object, in the PR that makes it; the test fails on any change until
// the snapshot is updated (`pnpm --filter @composable-os/products exec vitest run -u`).
//
// scripts/check-generated.mjs runs it from `pnpm lint` with `--update=none`, so a stale snapshot
// fails lint too; EXPANDED_OBJECTS_SNAPSHOT points it at a copy, for that script's own test.
//
// Keys are sorted, except an object's fields, whose order is the order forms and tables show.
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { repositoryPackIds } from "@composable-os/product/packs";
import { type Extension, toManifest } from "@composable-os/sdk";
import { expect, it } from "vitest";

const root = join(dirname(fileURLToPath(import.meta.url)), "../..");

function canonical(value: unknown, keepOrder = false): unknown {
  if (Array.isArray(value)) return value.map((item) => canonical(item));
  if (typeof value !== "object" || value === null) return value;
  const entries = Object.entries(value as Record<string, unknown>);
  if (!keepOrder) entries.sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
  return Object.fromEntries(entries.map(([key, item]) => [key, canonical(item, key === "fields")]));
}

it("every shipped pack object's expanded manifest is the committed one", async () => {
  const objects: Record<string, unknown> = {};
  const ids = repositoryPackIds(root);
  expect(ids.length).toBeGreaterThan(10);
  for (const id of ids) {
    const extension = (await import(join(root, "packs", id, "index.ts"))).default as Extension;
    const manifest = toManifest(extension);
    for (const [name, object] of Object.entries(manifest.objects)) {
      objects[`${id}.${name}`] = canonical(object);
    }
  }
  await expect(`${JSON.stringify(objects, null, 2)}\n`).toMatchFileSnapshot(
    process.env.EXPANDED_OBJECTS_SNAPSHOT ||
      join(root, "products/test/__snapshots__/expanded-objects.json"),
  );
});
