// The preview page's build: the blocks are read where they sit (packs/<id>/blocks/<block>/ and
// blocks/), their base-layer sibling imports joined to blocks/ as the admin's build joins them
// (apps/app/pack-blocks-plugin.ts), and React Native drawn by react-native-web.
import { createRequire } from "node:module";
import { dirname } from "node:path";
import { fileURLToPath } from "node:url";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";
import { packBlocks } from "../app/pack-blocks-plugin.ts";

// The blocks sit outside this package, so react-native-web is named by where it is installed here.
const RN_WEB = dirname(createRequire(import.meta.url).resolve("react-native-web/package.json"));
// lucide's native icons draw with react-native-svg; on the web the same icons are lucide-react's,
// which take the same props.
const LUCIDE = createRequire(import.meta.url).resolve("lucide-react");
const REPO_ROOT = fileURLToPath(new URL("../..", import.meta.url));
// A native block's own drawings (a map's markers) are react-native-svg's; here they are the
// browser's SVG elements (src/svg-shim.tsx).
const SVG = fileURLToPath(new URL("./src/svg-shim.tsx", import.meta.url));
// What native-base/theme.ts reads as ../brand.ts (frames/brand.ts): blocks/brand.ts unless the page
// names a theme.
const BRAND = fileURLToPath(new URL("./frames/brand.ts", import.meta.url));

export default defineConfig({
  plugins: [packBlocks(REPO_ROOT), tailwindcss(), react()],
  resolve: {
    alias: [
      { find: /^react-native$/, replacement: RN_WEB },
      { find: /^lucide-react-native$/, replacement: LUCIDE },
      { find: /^react-native-svg$/, replacement: SVG },
      // The phone theme's brand: the platform's, or the one the frames check's page names.
      { find: /^\.\.\/brand\.ts$/, replacement: BRAND },
    ],
    // One React for the page: a pack's own node_modules may hold another copy.
    dedupe: ["react", "react-dom"],
    extensions: [".web.tsx", ".web.ts", ".web.js", ".tsx", ".ts", ".mjs", ".js", ".jsx", ".json"],
  },
  // Bundled together at the start: the dependency scan cannot follow the admin's virtual modules,
  // so without this a dependency found later (React Native, Radix, cmdk) is bundled again with React, and
  // the page holds two Reacts (a native preview throws "useContext of null").
  optimizeDeps: {
    include: [
      "@tanstack/react-query",
      // cmdk (ui-command): a part's own dependency found late re-bundles React the same way.
      "cmdk",
      "class-variance-authority",
      "clsx",
      "lucide-react",
      "radix-ui",
      "react",
      "react-dom",
      "react-dom/client",
      "react-native",
      "react/jsx-dev-runtime",
      "react/jsx-runtime",
      "tailwind-merge",
    ],
  },
  define: { __DEV__: "false" },
  server: { fs: { allow: [REPO_ROOT] } },
  build: { outDir: "dist", emptyOutDir: true },
});
