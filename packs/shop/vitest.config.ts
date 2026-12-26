import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { defineExtensionTestConfig } from "@composable-os/config/extension-test";
import { mergeConfig } from "vitest/config";

const dir = dirname(fileURLToPath(import.meta.url));

// The block tests draw the web blocks where they sit, on the server (renderToStaticMarkup), as a
// client's site renders them. Their sibling imports are as after `cos add` (`../ui-button/…`,
// `../web-agree/…`, `../web-pay/…`): joined here to the platform's `blocks/`, as the blocks' tsconfig does with
// `rootDirs`.
export default mergeConfig(
  defineExtensionTestConfig({
    include: ["test/**/*.test.ts", "test/**/*.test.tsx"],
  }),
  {
    resolve: {
      alias: [
        {
          find: /^\.\.\/(ui-[a-z-]+|web-agree|web-pay|web-who-can)\//,
          replacement: `${join(dir, "../../blocks")}/$1/`,
        },
      ],
    },
  },
);
