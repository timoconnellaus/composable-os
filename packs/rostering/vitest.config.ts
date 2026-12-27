import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { defineExtensionTestConfig } from "@composable-os/config/extension-test";
import { mergeConfig } from "vitest/config";

const dir = dirname(fileURLToPath(import.meta.url));

// A block test reads a web block where it sits. Its sibling imports are as after `cos add`
// (`../ui-field/…`): joined here to the platform's `blocks/`, as the blocks' tsconfig does with
// `rootDirs`.
export default mergeConfig(
  defineExtensionTestConfig({
    // The ones pressed through in a DOM (`*.dom.test.tsx`) have their own config, in test/.
    include: ["test/**/*.test.ts", "test/**/!(*.dom).test.tsx"],
  }),
  {
    resolve: {
      alias: [{ find: /^\.\.\/(ui-[a-z-]+)\//, replacement: `${join(dir, "../../blocks")}/$1/` }],
    },
  },
);
