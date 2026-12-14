import { execSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { hostAlias, productsAlias } from "@composable-os/product/node";
import tailwindcss from "@tailwindcss/vite";
import { tanstackStart } from "@tanstack/react-start/plugin/vite";
import viteReact from "@vitejs/plugin-react";
import { defineConfig, type Plugin } from "vite";
import { packBlocks } from "./pack-blocks-plugin.ts";
import pkg from "./package.json" with { type: "json" };
import { packScreens } from "./screens-plugin.ts";
import { configuratorSpecs } from "./src/components/integrations/configurator/vite-plugin.ts";

function gitCommit(): string {
  // A build in CI names its commit; else the local checkout.
  const fromEnv = process.env.GIT_COMMIT;
  if (fromEnv) return fromEnv;
  try {
    return execSync("git rev-parse HEAD", { stdio: ["ignore", "pipe", "ignore"] })
      .toString()
      .trim();
  } catch {
    return "unknown";
  }
}

const REPO_ROOT = fileURLToPath(new URL("../..", import.meta.url));
const here = (file: string) => fileURLToPath(new URL(file, import.meta.url));

/**
 * The runner's generated text modules (`*.txt`: the SDK bundle, the checker, the shipped packs,
 * apps/runner/scripts/bundle.mjs) as strings, as the Workers' Text modules were.
 */
function textModules(): Plugin {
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

// The app on Node (stage 68 step 7, ADR 1310): TanStack Start built for Node, the runner bundled
// in (src/node/host.ts constructs it in process), and every dependency in the server bundle
// (`ssr.noExternal`: with them external, Node resolved other versions than the build had, the
// spike's finding, docs/research/host-on-node-spike.md). `vite build` makes dist/server/server.js
// and dist/client, which node/main.mjs serves; `pnpm dev` (node/dev.mjs) runs Vite's dev server
// in the same process as the host. The `cloudflare:*` modules that code not yet moved still
// imports resolve to the stand-ins in src/node (workers-shim.ts says what they are for).
/**
 * Under `pnpm dev` the dependencies run as Node loads them, but for those that import the Workers'
 * modules, which only the aliases above can answer.
 */
const IMPORT_CLOUDFLARE = [
  "agents",
  "@cloudflare/workers-oauth-provider",
  "@cloudflare/computer",
  "@cloudflare/containers",
  "capnweb",
];

export default defineConfig(({ command }) => ({
  // `#/…` is src/ (tsconfig paths), as in `import { callOp } from "#/lib/operations"`.
  // COS_HOST builds for another host: the active host module becomes its definition. COS_PRODUCTS
  // builds with another catalogue (stage 92 Part A): the catalogue module becomes it.
  resolve: {
    alias: {
      "#": here("./src"),
      "cloudflare:workers": here("./src/node/workers-shim.ts"),
      "cloudflare:workflows": here("./src/node/workflows-shim.ts"),
      "cloudflare:email": here("./src/node/email-shim.ts"),
      ...hostAlias(),
      ...productsAlias(),
    },
  },
  define: {
    __APP_VERSION__: JSON.stringify(pkg.version),
    __APP_COMMIT__: JSON.stringify(gitCommit()),
  },
  ssr: { noExternal: command === "build" ? true : IMPORT_CLOUDFLARE, target: "node" },
  plugins: [
    textModules(),
    // Pack web blocks where they sit: the development page (/blocks) and the shipped packs'
    // staff screens (stage 47), which the production build holds too.
    packBlocks(REPO_ROOT),
    // The shipped packs' staff screens, one lazy chunk each (screens-plugin.ts, ADR 0660).
    packScreens(REPO_ROOT),
    tailwindcss(),
    // Gatekeeper resource pickers: the vendored configurator specs, rendered with our runtime.
    configuratorSpecs(),
    tanstackStart(),
    viteReact(),
  ],
}));
