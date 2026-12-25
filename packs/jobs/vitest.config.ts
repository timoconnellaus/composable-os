import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { defineExtensionTestConfig } from "@composable-os/config/extension-test";
import { mergeConfig } from "vitest/config";

const dir = dirname(fileURLToPath(import.meta.url));
const blocks = join(dir, "../../blocks");

// The phone's screens are drawn where they sit, in Node. Their base-layer imports are siblings,
// as after `cos add` (`../native-base/…`): joined here to the platform's `blocks/`, as the
// blocks' tsconfig does with `rootDirs`. React Native, its icons and its drawings are drawn with
// plain elements in their place (the shared shims in blocks/test).
export default mergeConfig(
  defineExtensionTestConfig({ include: ["test/**/*.test.ts", "test/**/*.test.tsx"] }),
  {
    resolve: {
      alias: [
        { find: /^react-native$/, replacement: join(blocks, "test/react-native-shim.tsx") },
        { find: /^lucide-react-native$/, replacement: join(blocks, "test/lucide-shim.tsx") },
        { find: /^react-native-svg$/, replacement: join(blocks, "test/svg-shim.tsx") },
        {
          find: /^\.\.\/(ui-[a-z-]+|native-base|native-app|native-sign-in)\//,
          replacement: `${blocks}/$1/`,
        },
        // The one part drawn by another pack: a customer's answer to marketing, Pipelines' own.
        {
          find: /^\.\.\/pipelines-offers\//,
          replacement: `${join(dir, "../pipelines/blocks/pipelines-offers")}/`,
        },
      ],
    },
  },
);
