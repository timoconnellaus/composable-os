import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { defineExtensionTestConfig } from "@composable-os/config/extension-test";
import { mergeConfig } from "vitest/config";

const dir = dirname(fileURLToPath(import.meta.url));
const blocks = join(dir, "../../blocks");

// A block test imports a block where it sits. Its base-layer imports are siblings, as after
// `cos add` (`../ui-queue/…`, `../native-base/…`): joined here to the platform's `blocks/`, as
// the blocks' tsconfigs do with `rootDirs`. The phone's screens are drawn in Node: React Native,
// its icons and its drawings have plain elements in their place (the shared shims in blocks/test).
export default mergeConfig(
  defineExtensionTestConfig({ include: ["test/**/*.test.ts", "test/**/*.test.tsx"] }),
  {
    resolve: {
      alias: [
        { find: /^react-native$/, replacement: join(blocks, "test/react-native-shim.tsx") },
        { find: /^lucide-react-native$/, replacement: join(blocks, "test/lucide-shim.tsx") },
        { find: /^react-native-svg$/, replacement: join(blocks, "test/svg-shim.tsx") },
        { find: /^\.\.\/((?:ui|web|native)-[a-z-]+)\//, replacement: `${blocks}/$1/` },
      ],
    },
  },
);
