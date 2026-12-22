// The pack blocks plugin (pack-blocks-plugin.ts) builds a base block a pack's block imports as a
// sibling folder exactly as the base layer's own import of it builds. v0.1.0-beta.42 failed its
// reproducibility check because it did not: the plugin returned the file as a bare path, without
// its package.json, so the bundler took the module for neither ESM nor CommonJS and interop with
// React differently, and a hook both reached that way and directly built one way or the other by
// whichever import was resolved first.
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { build, type Rollup } from "vite";
import { afterAll, describe, expect, it } from "vitest";
import { packBlocks } from "../pack-blocks-plugin.ts";

const temps: string[] = [];
afterAll(() => {
  for (const dir of temps) rmSync(dir, { recursive: true, force: true });
});

/**
 * A repository whose base layer has a hook that imports a CommonJS module, and a pack whose block
 * imports that hook as `../ui-hooks/…`, as a block copied into a client app does.
 */
function repository(): string {
  const root = mkdtempSync(join(tmpdir(), "cos-pack-blocks-"));
  temps.push(root);
  const files: Record<string, string> = {
    "blocks/package.json": JSON.stringify({ name: "blocks", type: "module" }),
    "blocks/ui-hooks/dep.cjs": "module.exports = { answer: 42 };\n",
    "blocks/ui-hooks/use-answer.ts":
      'import dep from "./dep.cjs";\nexport const useAnswer = () => dep.answer;\n',
    "packs/desk/package.json": JSON.stringify({ name: "desk", type: "module" }),
    "packs/desk/blocks/desk-card/card.ts":
      'import { useAnswer } from "../ui-hooks/use-answer.ts";\nexport const card = () => useAnswer();\n',
  };
  for (const [path, text] of Object.entries(files)) {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), text);
  }
  return root;
}

/** The code of a build of `entry` (one chunk), with the plugin. */
async function built(root: string, entry: string): Promise<string> {
  const result = await build({
    configFile: false,
    root,
    logLevel: "silent",
    plugins: [packBlocks(root)],
    build: { write: false, minify: false, lib: { entry, formats: ["es"], fileName: "entry" } },
  });
  const outputs = (Array.isArray(result) ? result : [result]) as Rollup.RollupOutput[];
  const chunks = outputs
    .flatMap((o) => o.output)
    .filter((o): o is Rollup.OutputChunk => o.type === "chunk");
  return chunks.map((c) => c.code).join("\n");
}

/**
 * How the build reads the CommonJS module: as Node's ESM does (`__toESM(…, 1)`, the module's
 * package.json says `"type": "module"`), or not.
 */
function interop(code: string): "node" | "not node" | undefined {
  const call = code.match(/var import_dep = [\s\S]*?\}\)\)\)\(\)(, 1)?\);/);
  if (!call) return undefined;
  return call[1] ? "node" : "not node";
}

describe("a base block a pack's block imports as a sibling folder", () => {
  it("builds as the base layer's own import of it builds: an ES module, by its package.json", async () => {
    const root = repository();
    const throughPack = await built(root, join(root, "packs/desk/blocks/desk-card/card.ts"));
    const direct = await built(root, join(root, "blocks/ui-hooks/use-answer.ts"));
    expect(interop(direct)).toBe("node");
    expect(interop(throughPack)).toBe(interop(direct));
  }, 60_000);
});
