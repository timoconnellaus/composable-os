import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

const dir = dirname(fileURLToPath(import.meta.url));
const here = (path: string) => join(dir, path);

// The screens driven in a DOM (`*.dom.test.tsx` here): pressed and typed in, as a person does, in
// happy-dom under Node (as Levels' are, packs/levels/test/vitest.dom.config.ts). The blocks'
// sibling imports are as after `cos add` (`../ui-button/…`): joined here to the platform's
// `blocks/`, as the blocks' tsconfig does with `rootDirs`. In UTC, as the pack's other tests run,
// so a time shown in the business's zone is checked against a device in another.
export default defineConfig({
  test: {
    environment: "happy-dom",
    env: { TZ: "UTC" },
    include: ["test/**/*.dom.test.tsx"],
  },
  resolve: {
    alias: [
      { find: /^\.\.\/(ui-[a-z-]+)\//, replacement: `${here("../../../blocks")}/$1/` },
    ],
  },
});
