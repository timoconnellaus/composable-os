import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

const dir = dirname(fileURLToPath(import.meta.url));

// The blocks drawn where they sit, in Node: React Native is drawn with plain elements in its place
// (test/react-native-shim.tsx). The template mobile app's Account tab imports its copied blocks
// as `./blocks/<block>/…` (src/blocks/ in a client repo, which cos create fills): read here from
// this folder, as its tsconfig.platform.json does; its own account-sections.gen.ts stays its own.
// lucide's icons draw with react-native-svg, a native module: test/lucide-shim.tsx draws each as
// a plain element named for the icon, and test/svg-shim.tsx a part's own drawing (a map's markers).
// The phone's files and calendar are test/expo-shim.ts.
export default defineConfig({
  test: { include: ["test/**/*.test.tsx"], testTimeout: 30_000 },
  resolve: {
    alias: [
      { find: /^react-native$/, replacement: join(dir, "test/react-native-shim.tsx") },
      { find: /^lucide-react-native$/, replacement: join(dir, "test/lucide-shim.tsx") },
      { find: /^react-native-svg$/, replacement: join(dir, "test/svg-shim.tsx") },
      {
        find: /^expo-(?:file-system|calendar\/legacy)$/,
        replacement: join(dir, "test/expo-shim.ts"),
      },
      { find: /^\.\/blocks\/((?:native|web)-[a-z-]+)\//, replacement: `${dir}/$1/` },
    ],
  },
});
