import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

const dir = dirname(fileURLToPath(import.meta.url));

// The blocks driven in a DOM (`*.dom.test.tsx` here): pressed, as a person does, in happy-dom
// under Node; workerd, where the other tests run, has no DOM. The blocks' sibling imports are
// joined as in the pack's vitest.config.ts.
export default defineConfig({
  test: {
    environment: "happy-dom",
    include: ["test/**/*.dom.test.tsx"],
  },
  resolve: {
    alias: [
      {
        find: /^\.\.\/((?:ui|web)-[a-z-]+)\//,
        replacement: `${join(dir, "../../../blocks")}/$1/`,
      },
    ],
  },
});
