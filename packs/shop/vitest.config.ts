import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { defineExtensionTestConfig } from "@composable-os/config/extension-test";
import { mergeConfig } from "vitest/config";

const dir = dirname(fileURLToPath(import.meta.url));
const blocks = join(dir, "../../blocks");

// The block tests draw the web blocks where they sit, on the server (renderToStaticMarkup), as a
// client's site renders them. Their sibling imports are as after `cos add` (`../ui-button/…`,
// `../web-agree/…`, `../web-pay/…`): joined here to the platform's `blocks/`, as the blocks' tsconfig does with
// `rootDirs`. The screens pressed through (`*.dom.test.tsx`) run in happy-dom; the phone's are drawn
// with plain elements in place of React Native's (the shared shims in blocks/test).
export default mergeConfig(
  defineExtensionTestConfig({
    include: ["test/**/*.test.ts", "test/**/*.test.tsx"],
  }),
  {
    resolve: {
      alias: [
        { find: /^react-native$/, replacement: join(blocks, "test/react-native-shim.tsx") },
        { find: /^lucide-react-native$/, replacement: join(blocks, "test/lucide-shim.tsx") },
        { find: /^react-native-svg$/, replacement: join(blocks, "test/svg-shim.tsx") },
        { find: /^\.\.\/((?:ui|native|web)-[a-z-]+)\//, replacement: `${blocks}/$1/` },
      ],
    },
  },
);
