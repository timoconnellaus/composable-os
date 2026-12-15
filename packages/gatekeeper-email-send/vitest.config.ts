import { defineConfig } from "vitest/config";

// Plain Node: the SES transport against an injected fetch, the sender's address and its
// configurator (whose JSX is the authoring API's `h`). The module's own tests run in apps/runner
// (email-send-module-*.test.ts).
export default defineConfig({
  oxc: { jsx: { runtime: "classic", pragma: "h", pragmaFrag: "Fragment" } },
  test: { include: ["test/**/*.test.ts"] },
});
