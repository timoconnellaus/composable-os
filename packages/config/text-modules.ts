// The runner's generated text modules (`*.txt`: the SDK bundle, the checker, the shipped packs,
// apps/runner/scripts/bundle.mjs) as strings, as the Workers' Text modules were: for the app's
// Node build (apps/app/vite.config.ts) and the runner's Node suite (apps/runner/vitest.node.config.ts).
import { readFileSync } from "node:fs";
import type { Plugin } from "vitest/config";

export function textModules(): Plugin {
  return {
    name: "cos-text-modules",
    enforce: "pre",
    load(id) {
      const file = id.split("?")[0] ?? id;
      if (!file.endsWith(".txt") || id.includes("?")) return null;
      // A JavaScript module: Rolldown would otherwise read a `.txt` as text a second time.
      return {
        code: `export default ${JSON.stringify(readFileSync(file, "utf8"))};`,
        moduleType: "js",
      };
    },
  };
}
