import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { defineWorkersTestConfig } from "@composable-os/config/vitest";
import { mergeConfig } from "vitest/config";

const dir = dirname(fileURLToPath(import.meta.url));

// The block tests draw the web blocks where they sit, on the server (renderToStaticMarkup), as a
// client's site renders them. Their sibling imports are as after `cos add` (`../ui-button/…`,
// `../web-agree/…`): joined here to the platform's `blocks/`, as the blocks' tsconfig does with
// `rootDirs`.
export default mergeConfig(
  defineWorkersTestConfig({
    workers: {
      miniflare: { compatibilityDate: "2026-10-01", compatibilityFlags: ["nodejs_compat"] },
    },
    include: ["test/**/*.test.ts", "test/**/*.test.tsx"],
  }),
  {
    resolve: {
      alias: [
        {
          find: /^\.\.\/(ui-[a-z-]+|web-agree)\//,
          replacement: `${join(dir, "../../blocks")}/$1/`,
        },
      ],
    },
  },
);
