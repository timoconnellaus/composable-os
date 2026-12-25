import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

const dir = dirname(fileURLToPath(import.meta.url));
const here = (path: string) => join(dir, path);

// The screens driven in a DOM (`*.dom.test.tsx` here): pressed and typed in, as a person does, in
// happy-dom under Node (as Knowledge's are, packs/knowledge/test/vitest.dom.config.ts). The
// blocks' sibling imports are as after `cos add` (`../ui-button/…`, `../native-base/…`): joined
// here to the platform's `blocks/`, as the blocks' tsconfigs do with `rootDirs`. React Native is
// drawn with plain elements in its place (react-native-shim.tsx). In UTC, as the pack's other
// tests run, so a time shown in the business's zone is checked against a device in another.
export default defineConfig({
  test: {
    environment: "happy-dom",
    env: { TZ: "UTC" },
    include: ["test/**/*.dom.test.tsx"],
    // A whole set-up is one test: long on a busy machine.
    testTimeout: 30_000,
  },
  resolve: {
    alias: [
      { find: "react-native", replacement: here("./react-native-shim.tsx") },
      // The app's icons, drawn as the website's: the native ones load React Native itself.
      { find: "lucide-react-native", replacement: "lucide-react" },
      {
        find: /^\.\.\/(ui-[a-z-]+|native-base)\//,
        replacement: `${here("../../../blocks")}/$1/`,
      },
    ],
  },
});
