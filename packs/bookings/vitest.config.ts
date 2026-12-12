import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { defineWorkersTestConfig } from "@composable-os/config/vitest";
import { mergeConfig } from "vitest/config";

const dir = dirname(fileURLToPath(import.meta.url));

// A block test imports a block where it sits: its sibling imports are as after `cos add`
// (`../ui-queue/…`), joined here to the platform's `blocks/`, as the blocks' tsconfigs do with
// `rootDirs` (as Knowledge's).
export default mergeConfig(
  defineWorkersTestConfig({
    workers: {
      miniflare: { compatibilityDate: "2026-10-01", compatibilityFlags: ["nodejs_compat"] },
    },
  }),
  {
    resolve: {
      alias: [
        {
          find: /^\.\.\/(ui-[a-z-]+)\//,
          replacement: `${join(dir, "../../blocks")}/$1/`,
        },
      ],
    },
  },
);
