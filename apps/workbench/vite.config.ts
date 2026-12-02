// The workbench's build: the shell (index.html) and one frame per drawing (frame.html). Parts are
// read where they sit: packages/ui, the blocks' native base, and the app's components, whose
// `#/…` imports resolve into apps/app/src as the app's own build resolves them. Two modules are
// swapped for the workbench's: the app's one door to the server (`#/server/call-operation`), so
// an app part's operations are answered by its scenario, and the native brand (`blocks/brand.ts`),
// so a native part is drawn on a light and a dark brand. The dev server also serves the
// workbench's own API (server/api.ts): comments, records and fingerprints, kept in files.
import { createRequire } from "node:module";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";
import { packBlocks } from "../app/pack-blocks-plugin.ts";
import { workbenchApi } from "./server/api.ts";

const HERE = fileURLToPath(new URL(".", import.meta.url));
const REPO_ROOT = resolve(HERE, "../..");
const APP_SRC = resolve(REPO_ROOT, "apps/app/src");
const RN_WEB = dirname(createRequire(import.meta.url).resolve("react-native-web/package.json"));

export default defineConfig({
  root: HERE,
  plugins: [
    packBlocks(REPO_ROOT),
    {
      // The app's server door and the native brand, swapped wherever they are imported from.
      name: "workbench-swaps",
      enforce: "pre",
      async resolveId(source, importer) {
        // `#/` is aliased first, so the import arrives as apps/app/src/server/call-operation.
        if (/(^#|\/apps\/app\/src)\/server\/call-operation(\.ts)?$/.test(source))
          return resolve(HERE, "src/fake/call-operation.ts");
        if (importer && /(^|\/)brand(\.ts)?$/.test(source)) {
          const target = resolve(
            dirname(importer),
            source.endsWith(".ts") ? source : `${source}.ts`,
          );
          if (target === resolve(REPO_ROOT, "blocks/brand.ts"))
            return resolve(HERE, "src/fake/brand.ts");
        }
        return null;
      },
    },
    {
      // The app's registry of packs' screens (apps/app/screens-plugin.ts): none here, so a part
      // that reads it (a record's tabs, a field card's "Open in …") draws with no pack screens.
      name: "workbench-no-screens",
      resolveId: (id) =>
        id === "virtual:cos-screens"
          ? "\0cos-screens"
          : id === "virtual:cos-screens-built"
            ? "\0cos-screens-built"
            : null,
      load: (id) =>
        id === "\0cos-screens"
          ? "export const SCREENS = {};\nexport const PACK_HOOKS = {};"
          : id === "\0cos-screens-built"
            ? "export const BUILT_SCREENS = {};"
            : null,
    },
    workbenchApi(REPO_ROOT),
    tailwindcss(),
    react(),
  ],
  resolve: {
    alias: [
      { find: /^react-native$/, replacement: RN_WEB },
      { find: /^#\//, replacement: `${APP_SRC}/` },
    ],
    dedupe: ["react", "react-dom", "@tanstack/react-query", "@tanstack/react-router"],
    extensions: [".web.tsx", ".web.ts", ".web.js", ".tsx", ".ts", ".mjs", ".js", ".jsx", ".json"],
  },
  define: {
    __DEV__: "false",
    __APP_VERSION__: JSON.stringify("0.0.0-workbench"),
    __APP_COMMIT__: JSON.stringify("workbench"),
  },
  server: { fs: { allow: [REPO_ROOT] } },
  build: {
    outDir: "dist",
    emptyOutDir: true,
    rollupOptions: {
      input: { shell: resolve(HERE, "index.html"), frame: resolve(HERE, "frame.html") },
    },
  },
});
