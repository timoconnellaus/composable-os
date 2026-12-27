import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

const dir = dirname(fileURLToPath(import.meta.url));
const blocks = join(dir, "../../../blocks");

// The blocks driven in a DOM (`*.dom.test.tsx` here): pressed, as a person does, in happy-dom
// under Node; workerd, where the other tests run, has no DOM. The blocks' sibling imports are
// joined as in the pack's vitest.config.ts. The phone's screens are drawn with plain elements for
// React Native, its icons and its drawings (the shared shims in blocks/test).
export default defineConfig({
  test: {
    environment: "happy-dom",
    include: ["test/**/*.dom.test.tsx"],
  },
  resolve: {
    alias: [
      // The phone's screens are drawn in Node (stage 171): the shared shims in blocks/test.
      { find: /^react-native$/, replacement: join(blocks, "test/react-native-shim.tsx") },
      { find: /^lucide-react-native$/, replacement: join(blocks, "test/lucide-shim.tsx") },
      { find: /^react-native-svg$/, replacement: join(blocks, "test/svg-shim.tsx") },
      { find: /^\.\.\/((?:ui|web|native)-[a-z-]+)\//, replacement: `${blocks}/$1/` },
    ],
  },
});
