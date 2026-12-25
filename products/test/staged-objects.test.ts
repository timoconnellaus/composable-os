// One kind of board (ADR 1920): every record that moves through the stages of a pipeline is the
// staged archetype's, so a board, a move and a report written against it work for each of them. A
// pack that wires the `stages` behaviour by hand starts a second kind, and fails here.
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { repositoryPackIds } from "@composable-os/product/packs";
import { type Extension, toManifest } from "@composable-os/sdk";
import { expect, it } from "vitest";

const root = join(dirname(fileURLToPath(import.meta.url)), "../..");

it("every record with stages takes the staged archetype", async () => {
  const staged: string[] = [];
  const byHand: string[] = [];
  for (const id of repositoryPackIds(root)) {
    const extension = (await import(join(root, "packs", id, "index.ts"))).default as Extension;
    for (const [name, object] of Object.entries(toManifest(extension).objects)) {
      if (!object.stages) continue;
      (object.archetype?.name === "staged" ? staged : byHand).push(`${id}.${name}`);
    }
  }
  expect(byHand).toEqual([]);
  // The three there are today, so a test that found nothing would fail too.
  expect(staged).toEqual(expect.arrayContaining(["deals.deal", "jobs.job", "pipelines.card"]));
});
