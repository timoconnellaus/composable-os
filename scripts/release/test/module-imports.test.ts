// A Worker's relative imports name its uploaded modules (module-imports.ts). The failing case is
// 0.1.0-beta.22's runner: its index.js kept the imports as written in src/executor/ and
// src/generated/, which Cloudflare refused (10021, "Invalid module specifier").
import { describe, expect, it } from "vitest";
import { moduleImportProblems, type UploadedModule } from "../module-imports.ts";

const text = (source: string) => new TextEncoder().encode(source);
const esm = (name: string, source: string): UploadedModule => ({
  name,
  type: "esm",
  bytes: text(source),
});
const txt = (name: string): UploadedModule => ({ name, type: "text", bytes: text("x") });

const runnerTextModules = [
  txt("generated/checker.txt"),
  txt("generated/sdk-bundle.txt"),
  txt("generated/shipped.txt"),
  esm("generated/sucrase.js", "export const transform = () => {};"),
];

describe("moduleImportProblems", () => {
  it("names each import beta.22's runner shipped that no uploaded module answers", async () => {
    const index = esm(
      "index.js",
      [
        'import CHECKER from "../generated/checker.txt";',
        'import SDK_BUNDLE from "../generated/sdk-bundle.txt";',
        'import SHIPPED_TEXT from "./shipped.txt";',
        'export const loadSucrase = () => import("./generated/sucrase.js");',
        "export default { CHECKER, SDK_BUNDLE, SHIPPED_TEXT };",
      ].join("\n"),
    );
    expect(await moduleImportProblems([index, ...runnerTextModules])).toEqual([
      `index.js imports "../generated/checker.txt", outside the Worker's modules`,
      `index.js imports "../generated/sdk-bundle.txt", outside the Worker's modules`,
      `index.js imports "./shipped.txt", but no module is named shipped.txt`,
    ]);
  });

  it("passes the runner's imports made from src/'s top, as it ships them now", async () => {
    const index = esm(
      "index.js",
      [
        'import CHECKER from "./generated/checker.txt";',
        'import SDK_BUNDLE from "./generated/sdk-bundle.txt";',
        'import SHIPPED_TEXT from "./generated/shipped.txt";',
        'export const loadSucrase = () => import("./generated/sucrase.js");',
        "export default { CHECKER, SDK_BUNDLE, SHIPPED_TEXT };",
      ].join("\n"),
    );
    expect(await moduleImportProblems([index, ...runnerTextModules])).toEqual([]);
  });

  it("resolves from the importing module's own folder", async () => {
    const nested = esm("generated/a.js", 'import B from "./b.txt"; export default B;');
    expect(await moduleImportProblems([nested, txt("generated/b.txt")])).toEqual([]);
    expect(await moduleImportProblems([nested, txt("b.txt")])).toEqual([
      'generated/a.js imports "./b.txt", but no module is named generated/b.txt',
    ]);
  });

  it("refuses a text file uploaded as another type", async () => {
    const index = esm("index.js", 'import T from "./t.txt"; export default T;');
    const wrongType: UploadedModule = { name: "t.txt", type: "data", bytes: text("x") };
    expect(await moduleImportProblems([index, wrongType])).toEqual([
      'index.js imports "./t.txt", a data module where its name says text',
    ]);
  });

  it("leaves bare specifiers and import specifiers inside strings alone", async () => {
    const index = esm(
      "index.js",
      [
        'import { WorkerEntrypoint } from "cloudflare:workers";',
        'import { Buffer } from "node:buffer";',
        // A Dynamic Worker's entry module, carried as a string: not an import of this Worker.
        'export const entry = `import x from "./not-here.js"; export default x;`;',
        "export default { WorkerEntrypoint, Buffer, entry };",
      ].join("\n"),
    );
    expect(await moduleImportProblems([index])).toEqual([]);
  });
});
