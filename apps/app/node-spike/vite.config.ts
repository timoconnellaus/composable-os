// Stage 68 step 1 (the spike, never merged): the app built for Node. The same plugins as
// ../vite.config.ts without `@cloudflare/vite-plugin`, and the `cloudflare:*` imports of the
// app's own code resolved to the stand-ins beside this file.
//   pnpm exec vite build --config node-spike/vite.config.ts
import { execSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { hostAlias, productsAlias } from "@composable-os/product/node";
import tailwindcss from "@tailwindcss/vite";
import { tanstackStart } from "@tanstack/react-start/plugin/vite";
import viteReact from "@vitejs/plugin-react";
import { defineConfig } from "vite";
import { packBlocks } from "../pack-blocks-plugin.ts";
import pkg from "../package.json" with { type: "json" };
import { packScreens } from "../screens-plugin.ts";
import { configuratorSpecs } from "../src/components/integrations/configurator/vite-plugin.ts";

const REPO_ROOT = fileURLToPath(new URL("../../..", import.meta.url));
const here = (file: string) => fileURLToPath(new URL(file, import.meta.url));

export default defineConfig({
  root: fileURLToPath(new URL("..", import.meta.url)),
  resolve: {
    alias: {
      "#": fileURLToPath(new URL("../src", import.meta.url)),
      "cloudflare:workers": here("./cloudflare-workers.ts"),
      "cloudflare:workflows": here("./cloudflare-workflows.ts"),
      "cloudflare:email": here("./cloudflare-email.ts"),
      ...hostAlias(),
      ...productsAlias(),
    },
  },
  define: {
    __APP_VERSION__: JSON.stringify(pkg.version),
    __APP_COMMIT__: JSON.stringify(
      execSync("git rev-parse HEAD", { stdio: ["ignore", "pipe", "ignore"] }).toString().trim(),
    ),
  },
  build: { outDir: "dist-node" },
  // Every dependency in the bundle: resolved from apps/app at run time, externals found other
  // versions than the build did (`@ai-sdk/provider-utils`), and `agents` imports cloudflare:*.
  ssr: { noExternal: true },
  plugins: [
    packBlocks(REPO_ROOT),
    packScreens(REPO_ROOT),
    tailwindcss(),
    configuratorSpecs(),
    tanstackStart(),
    viteReact(),
  ],
});
