// The sandbox function's package (stage 69; the release packages it, stage 70 step 2): the
// function's entry bundled for Lambda's Node runtime into dist/function/:
//   index.mjs   the handler (`index.handler`): the function's own process (src/function/handler.ts)
//   run.mjs     a run's process, one per run of a client's code (src/function/run-child.ts)
//   package.json  { "type": "module" }
// Nothing else goes in: the SDK and the extension's modules arrive as data, through the door.
import { mkdir, rm, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";

const here = dirname(fileURLToPath(import.meta.url));
const out = join(here, "..", "dist", "function");
await rm(out, { recursive: true, force: true });
await mkdir(out, { recursive: true });
const common = {
  bundle: true,
  format: "esm",
  platform: "node",
  // Lambda's nodejs24.x, the Node the host runs (stage 69: "the Node version the host does").
  target: "node24",
  legalComments: "none",
  logLevel: "warning",
};
await build({
  ...common,
  entryPoints: [join(here, "..", "src", "function", "handler.ts")],
  outfile: join(out, "index.mjs"),
});
await build({
  ...common,
  entryPoints: [join(here, "..", "src", "function", "run-child.ts")],
  outfile: join(out, "run.mjs"),
});
await writeFile(join(out, "package.json"), `${JSON.stringify({ type: "module" })}\n`);
console.log(`built the sandbox function into ${out}`);
