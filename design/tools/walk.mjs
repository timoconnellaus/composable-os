#!/usr/bin/env node
// A whole job as one page a person clicks through (apps/screens/waiting/walks), built from the
// shared parts into an .html file with its script beside it (kim's library takes no file over
// 1.4 MB): for trying a job before its screens are built.
//
//   node design/tools/walk.mjs <out.html> [--page <main.tsx in walks>] [--title <title>]
import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { basename, join, resolve } from "node:path";

const ROOT = join(import.meta.dirname, "../..");
const SCREENS = join(ROOT, "apps/screens");
const args = process.argv.slice(2);
const flag = (name, fallback) => {
  const at = args.indexOf(name);
  return at < 0 ? fallback : args.splice(at, 2)[1];
};
const page = flag("--page", "main.tsx");
const title = flag("--title", "Set up a class · click-through");
const out = args[0];
if (!out) throw new Error("Say where the page goes: node design/tools/walk.mjs <out.html>");

const { build } = await import(createRequire(join(SCREENS, "package.json")).resolve("vite"));
const dir = mkdtempSync(join(tmpdir(), "walk-"));
await build({
  configFile: join(SCREENS, "vite.config.ts"),
  root: SCREENS,
  logLevel: "error",
  resolve: {
    alias: [
      { find: /^#\//, replacement: `${join(ROOT, "apps/app/src")}/` },
      // The same icons once: the config names lucide-react's whole CommonJS file for the phone's.
      { find: /^lucide-react-native$/, replacement: "lucide-react" },
      // The brand a member's phone is drawn in inside the page.
      { find: /^\.\.\/brand\.ts$/, replacement: join(SCREENS, "waiting/walks/brand.ts") },
    ],
  },
  build: {
    outDir: dir,
    emptyOutDir: true,
    assetsInlineLimit: 10_000_000,
    cssCodeSplit: false,
    rollupOptions: {
      input: join(SCREENS, "waiting/walks", page),
      output: { format: "iife", entryFileNames: "walk.js", assetFileNames: "[name][extname]" },
    },
  },
});
const files = readdirSync(dir);
const read = (end) =>
  files
    .filter((f) => f.endsWith(end))
    .map((f) => readFileSync(join(dir, f), "utf8"))
    .join("\n");
const script = resolve(out).replace(/\.html$/, ".js");
const html = `<!doctype html>
<html lang="en" data-brand="Gym" data-theme="Light">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${title}</title>
<style>${read(".css").replaceAll("</style", "<\\/style")}
html, body, #root { height: 100%; }
*, *::before, *::after { caret-color: auto !important; }
</style>
</head>
<body>
<div id="root"></div>
<script src="./${basename(script)}"></script>
</body>
</html>
`;
writeFileSync(script, read(".js"));
writeFileSync(resolve(out), html);
rmSync(dir, { recursive: true });
console.log(`${out}: ${Math.round(html.length / 1024)} KB`);
