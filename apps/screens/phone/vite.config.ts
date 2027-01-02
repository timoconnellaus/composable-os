// The phone app in a browser against a real host, for the gym's days end to end (stage 191):
//
//   COS_HOST=http://localhost:5173 pnpm --filter @composable-os/screens phone     port 4324
//
// It is the template's own app (App.tsx and its member tabs), its blocks read where they sit in
// this repository, drawn by react-native-web as the preview page draws them (../vite.config.ts).
// Expo's modules are stood in for by expo.tsx. The host sees what a phone sends: a token and no
// cookie, no origin.
import { existsSync, readdirSync } from "node:fs";
import { dirname, join, sep } from "node:path";
import { fileURLToPath } from "node:url";
import react from "@vitejs/plugin-react";
import { defineConfig, type Plugin, runnerImport } from "vite";
import { packBlocks } from "../../app/pack-blocks-plugin.ts";
import preview from "../vite.config.ts";

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, "../../..");
const mobile = join(root, "templates/client/apps/mobile");
const generated = join(here, ".generated");
const host = process.env.COS_HOST ?? "http://localhost:5173";

/** A block's folder where it sits: the base layer's, or the one pack's that has it. */
function blockPath(path: string): string | null {
  const base = join(root, "blocks", path);
  if (existsSync(base)) return base;
  const packs = join(root, "packs");
  for (const pack of readdirSync(packs)) {
    const at = join(packs, pack, "blocks", path);
    if (existsSync(at)) return at;
  }
  return null;
}

/** The app's own files as they are once cos has written a gym's: its blocks, client and tabs. */
function gymApp(): Plugin {
  return {
    name: "cos-gym-phone-app",
    enforce: "pre",
    async buildStart() {
      const { module } = await runnerImport<typeof import("./generate.ts")>(
        join(here, "generate.ts"),
      );
      module.generate(root, generated);
    },
    async resolveId(source, importer) {
      if (!importer?.startsWith(mobile + sep)) return null;
      if (source.endsWith("/src/tabs.tsx")) return join(mobile, "src/tabs.members.tsx");
      if (source === "./client/customer.ts") return join(generated, "customer.ts");
      const block = /\/blocks\/(.+)$/.exec(source)?.[1];
      if (block === "account-sections.gen.ts") return join(generated, "account-sections.ts");
      if (block) return blockPath(block);
      // What the app's package.json names is found from this package, which has one of each.
      if (/^[@\w]/.test(source)) return await this.resolve(source, join(here, "main.tsx"));
      return null;
    },
  };
}

const aliases = (preview.resolve?.alias ?? []) as { find: RegExp; replacement: string }[];

export default defineConfig({
  root: here,
  plugins: [gymApp(), packBlocks(root), react()],
  resolve: {
    ...preview.resolve,
    alias: [
      {
        find: /^(expo-[\w-]+(\/legacy)?|react-native-safe-area-context)$/,
        replacement: join(here, "expo.tsx"),
      },
      ...aliases.map((a) =>
        a.find.source.includes("brand") ? { ...a, replacement: join(here, "brand.ts") } : a,
      ),
    ],
  },
  define: { __DEV__: "false" },
  optimizeDeps: {
    include: [
      "@tanstack/react-query",
      "lucide-react",
      "react",
      "react-dom",
      "react-dom/client",
      "react-native",
      "react/jsx-dev-runtime",
      "react/jsx-runtime",
    ],
  },
  server: {
    port: Number(process.env.PHONE_PORT ?? 4324),
    strictPort: true,
    fs: { allow: [root] },
    proxy: {
      "/api": {
        target: host,
        changeOrigin: true,
        configure: (proxy) => {
          proxy.on("proxyReq", (request) => {
            for (const name of ["origin", "referer", "cookie"]) request.removeHeader(name);
            for (const name of ["site", "mode", "dest"]) request.removeHeader(`sec-fetch-${name}`);
          });
        },
      },
    },
  },
});
